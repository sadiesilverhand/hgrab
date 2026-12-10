import pc from "picocolors";
import { fileNameFactory } from "./fileNameFactory";
import { parseID, parseDetails } from "./parseDetails";
import { find3DSMount, loadSeedDB, seedPath } from "./install";
import { unlink } from "node:fs/promises";
import { generateForwarder } from "./forwarder";
import { copyFile } from "node:fs/promises";

await (async () => {
    const args = process.argv.slice(2);

    // definitely accurate and foolproof guys
    const url = args.find((v) => v.startsWith("http"));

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

    if (!url) {
        console.log("provide url silly :3");
        return;
    }

    const parse = parseID(url);

    if (parse) {
        const details = await parseDetails(parse);
        if (!details) {
            console.log(
                "could not parse details, try loading the page and ensuring the captcha is completed?",
            );
            return;
        }

        console.log(
            "Downloading" +
                pc.green(
                    ` ${details.title} ${details.type.at(0)?.toUpperCase() + details.type.slice(1)}${details.type == "update" ? " " + details.version.split(" ")[0] : ""}`,
                ),
        );

        let fileName = fileNameFactory(details);

        let proc = Bun.spawn(
            ["wget", "-q", "--show-progress", "-O", fileName, details.dl],
            {
                stdin: "inherit",
                stdout: "inherit",
                stderr: "inherit",
            },
        );

        let exitCode = await proc.exited;

        const nds = details.extension == "nds";

        if (!install) process.exit(exitCode);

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

            if (type != "native") fileName = fileName.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const ndsPath = filePrefix + fileName;

            if (type == "native")
                forwarderPath = await generateForwarder(fileName, ndsPath);
            
            console.log("moving file to", mount + ndsPath);
            await copyFile(fileName, mount + ndsPath);
        }

        if (type == "native")
            proc = Bun.spawn(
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

        exitCode = type == "3ds" ? await proc.exited : 0;

        if (deleteAfter) {
            console.log("removing leftover cia..");
            await unlink(fileName);
            if (nds && type == "native") {
                await unlink(forwarderPath);
            }
        }

        console.log("all done.. enjoy !! :P");

        process.exit(exitCode);
    }
})();
