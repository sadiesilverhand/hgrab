import { spawn } from "bun";
import { load } from "cheerio";
import picocolors from "picocolors";
import { chromium, type Browser, type BrowserContext } from "playwright";

export function parseID(url: string): string | undefined {
    const obj = new URL(url);

    return obj.pathname.split("/")[2];
}

export interface GameDetails {
    title: string;
    type: "base" | "update" | "dlc";
    extension: "cia" | "nds";
    version: string;
    dl: string;
    id: string;
}

let browser: Browser | undefined = undefined;
let context: BrowserContext | undefined = undefined;

export async function closeBrowser() {
    await browser?.close();
    browser = undefined;
    context = undefined;
}

export let xvfb:
    | Bun.Subprocess<Bun.SpawnOptions.Writable, Bun.SpawnOptions.Readable>
    | undefined = undefined;

export async function waitForCaptcha(
    url: string = "https://hshop.erista.me/t/36581",
) {
    if (!xvfb) {
        console.log(picocolors.yellow("spawning xvfb"));

        xvfb = await spawn(["Xvfb", ":99", "-screen", "0", "1280x720x24"], {});
        if (!xvfb) {
            throw "what how";
        }

        let resolved = false;

        await new Promise<void>(async (r) => {
            while (!resolved) {
                const check = Bun.spawnSync(["xdpyinfo", "-display", ":99"]);

                if (check.exitCode === 0) {
                    resolved = true;
                    r();
                }
            }
        });

        console.log("launched xvfb");
    }

    if (!browser)
        browser = await chromium.launch({
            headless: false,
            env: {
                ...process.env,
                WAYLAND_DISPLAY: undefined,
                DISPLAY: ":99",
            },
            args: [
                "--ozone-platform=x11",
                "--disable-blink-features=AutomationControlled",
            ],
        });
    if (!context)
        context = await browser.newContext({
            acceptDownloads: true,
        });

    console.log(picocolors.yellow("waiting for captcha to complete"));
    const page = await context.newPage();

    await page.goto(url);

    await page.waitForSelector(".btn-c3");
    console.log(picocolors.green("captcha completed!"));
}

export async function parseDetails(
    id: string,
): Promise<GameDetails | undefined> {
    const url = `https://hshop.erista.me/t/${id}`;

    console.log(picocolors.yellow("fetching details..."));

    await waitForCaptcha(url);

    const data = await fetch(url).then((e) => e.text());

    const $ = load(data);

    const title = $(".green.bold.nospace").first().text();

    const typelink = $('a.green.bold.inline-link.underline[href^="/c/"]')
        .first()
        .text();

    let type: "base" | "update" | "dlc";

    let extension: "cia" | "nds" = "cia";

    if (
        typelink.toLowerCase().includes("games") ||
        typelink.toLowerCase().includes("virtual-console")
    ) {
        type = "base";
    } else if (typelink.toLowerCase().includes("update")) {
        type = "update";
    } else {
        type = "dlc";
    }

    if (typelink.toLowerCase().includes("ds")) {
        type = "base";
        extension = "nds";
    }

    const version = $("span.red").first().text();

    const dl = $(".btn.btn-c3").first().attr("href");

    let isValueNull = false;

    [title, type, version, dl].forEach((v) => {
        if (!v) {
            isValueNull = true;
            return;
        }
    });

    if (isValueNull) return;

    return {
        title,
        type: type,
        version,
        dl: dl as any,
        id,
        extension,
    };
}
