"""Sample camera input cost and frame intervals in local Chrome with CPU throttling."""

import argparse
from shutil import which
from statistics import median

from playwright.sync_api import sync_playwright

SCENES = {
    "plane": ("#camera", "#chart .plane"),
    "data/housing": ("#analysis-angle", "#analysis-plot canvas"),
}

# Four input events per frame approximate bursts from a pointer device. Include a
# layout read, discard the first six frames, then measure intervals across actual frames.
BENCHMARK = """async ([controlSelector, plotSelector]) => {
    const control = document.querySelector(controlSelector);
    const container = document.querySelector(plotSelector).parentElement.closest("#chart, #analysis-plot");
    const intervals = [], batches = [];
    let previous;
    for (let i = 0; i < 65; i++) {
        const timestamp = await new Promise(requestAnimationFrame);
        const start = performance.now();
        for (let j = 0; j < 4; j++) {
            control.value = -145 + i * 2 + j;
            control.dispatchEvent(new Event("input", {bubbles: true}));
        }
        container.getBoundingClientRect();
        if (i > 5) {
            batches.push(performance.now() - start);
            intervals.push(timestamp - previous);
        }
        previous = timestamp;
    }
    const p95 = values => values.sort((a,b) => a-b)[Math.floor(values.length * .95)];
    return [p95(batches), p95(intervals)];
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://127.0.0.1:8760")
    parser.add_argument("--scene", choices=SCENES, default="plane")
    args = parser.parse_args()
    control, plot = SCENES[args.scene]
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=which("google-chrome") or which("chromium"),
        )
        page = browser.new_page(viewport={"width": 1366, "height": 900})
        page.goto(f"{args.url.rstrip('/')}/#{args.scene}")
        page.locator(plot).wait_for()
        session = page.context.new_cdp_session(page)
        session.send("Emulation.setCPUThrottlingRate", {"rate": 4})
        results = [page.evaluate(BENCHMARK, [control, plot]) for _ in range(3)]
        print(f"CPU ×4, {args.scene}. Median of three runs (ms)")
        print(f"Batch p95: {median(row[0] for row in results):.1f}")
        print(f"Frame interval p95: {median(row[1] for row in results):.1f}")
        browser.close()


if __name__ == "__main__":
    main()
