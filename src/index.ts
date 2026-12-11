import pc from "picocolors";
import { fileNameFactory } from "./fileNameFactory";
import { parseID, parseDetails, closeBrowser, xvfb } from "./parseDetails";
import { find3DSMount, loadSeedDB, seedPath } from "./install";
import { unlink } from "node:fs/promises";
import { generateForwarder } from "./forwarder";
import { copyFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

await (async () => {
    const args = process.argv.slice(2);

    // definitely accurate and foolproof guys
    const path = args.find(
        (v) => v.startsWith("http") || existsSync(resolve(v)),
    );

    let install = false;
    let deleteAfter = false;

    if (args.includes("-h")) {
        console.log(
            `
            USAGE

            hgrab $(url or list file path) [...args]

            ARGS

            [i] - install the game after download
            [ra] - remove the game after install
        `,
        );

        return;
    }

    args.forEach((a) => {
        if (a == "-i") install = true;
        if (a == "-ra") deleteAfter = true;
    });

    if (!path) {
        console.log("provide url or file path silly :3");
        return;
    }

    const urls = path.startsWith("http")
        ? [path]
        : readFileSync(path)
              .toString()
              .split("\n")
              .filter((url) => url && !url.startsWith("#") && url !== "");
    if (urls.length > 1) console.log(pc.cyan("downloading from list file"));

    try {
        {
            for (const url of urls) {
                const exitCode = await downloadFile({
                    url,
                    deleteAfter,
                    install,
                });
                if (exitCode !== 0) {
                    process.exitCode = exitCode;
                    return;
                }
            }
        }
    } finally {
        await closeBrowser();
        xvfb?.kill("SIGTERM");
    }

    console.log(pc.magenta("all done.. enjoy !! :P"));
})();

async function downloadFile({
    url,
    deleteAfter,
    install,
}: {
    url: string;
    deleteAfter: boolean;
    install: boolean;
}): Promise<number> {
    const parse = parseID(url);

    if (parse) {
        const details = await parseDetails(parse);
        if (!details || !details.dl || !details.id) {
            console.log(
                "could not parse details, try loading the page and ensuring the captcha is completed?",
            );
            return 1;
        }

        console.log(
            "Downloading" +
                pc.green(
                    ` ${details.title} ${details.type.at(0)?.toUpperCase() + details.type.slice(1)}${details.type == "update" ? " " + details.version.split(" ")[0] : ""}`,
                ),
        );

        let fileName = fileNameFactory(details);

        const proc = Bun.spawn(
            ["wget", "-q", "--show-progress", "-O", fileName, details.dl],
            {
                stdin: "inherit",
                stdout: "inherit",
                stderr: "inherit",
            },
        );

        const exitCode = await proc.exited;

        const nds = details.extension == "nds";

        if (exitCode !== 0 || !install) return exitCode;

        console.log("installing file :3");

        const [mount, type] = await find3DSMount();

        if (!mount || !type) {
            console.log(mount, type);

            throw "could not find mounted sd card";
        }

        console.log("found mounted sd card at", mount, "of type", type);

        // TODO: ensure the required files are actually in gm9/

        if (type == "native") await loadSeedDB();

        let forwarderPath = "";

        if (nds) {
            let filePrefix = "";

            switch (type) {
                case "native":
                    filePrefix = "/roms/nds/";
                    break;
                case "switch":
                    filePrefix = "/tico/roms/nds/";
                    break;
                default:
                    throw "invalid mount type ?";
            }

            let destinationFileName = fileName;

            if (type != "native")
                destinationFileName = fileName
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "");
            const ndsPath = filePrefix + fileName;

            if (type == "native")
                forwarderPath = await generateForwarder(fileName, ndsPath);

            console.log("moving file to", mount + filePrefix + destinationFileName);
            await copyFile(fileName, mount + filePrefix + destinationFileName);
        }

        if (type == "native") {
            const installer = Bun.spawn(
                [
                    "custominstall",
                    nds ? forwarderPath : fileName,
                    "-m",
                    mount + "/gm9/out/movable.sed",
                    "-b",
                    mount + "/gm9/out/boot9.bin",
                    "-s",
                    seedPath,
                    "--sd",
                    mount,
                ],
                {
                    stdin: "inherit",
                    stdout: "inherit",
                    stderr: "inherit",
                    env: {
                        ...process.env,
                        SEEDDB_PATH: seedPath,
                    },
                },
            );

            const installCode = await installer.exited;
            if (installCode !== 0) return installCode;
        }

        if (deleteAfter) {
            console.log("removing leftover cia..");
            await unlink(fileName);
            if (nds && type == "native") {
                await unlink(forwarderPath);
            }
        }

        console.log("finished downloading", details.title, details.type);

        return 0;
    } else {
        throw pc.redBright("failed to parse info :(");
    }
}
