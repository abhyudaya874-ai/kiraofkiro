import { beforeEach, describe, expect, it } from "vitest";
import { resetRateLimit } from "@/lib/research/rate-limit";
import { recordBuild, resetWorkbenches } from "@/lib/computer/workbench";
import { GET } from "./route";

const SID = "7c9577f2-389f-46ba-82ed-c82185dd8d25";
const get = (path: string[], url = `https://app.test/preview/${SID}/${path.join("/")}`) => GET(new Request(url), { params: Promise.resolve({ sid: SID, path }) });

beforeEach(() => {
  resetWorkbenches();
  resetRateLimit();
});

describe("the preview of what the shinigami built", () => {
  it("serves a page in the person's own browser, with the camera allowed for this origin", async () => {
    recordBuild(SID, "pumpkin/index.html", "<h1>Pinch the pumpkin</h1>");
    const r = await get(["pumpkin", "index.html"]);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("text/html");
    expect(r.headers.get("permissions-policy")).toContain("camera=(self)");
    expect(await r.text()).toContain("Pinch the pumpkin");
  });
  it("sends a folder link to its slash, so relative assets load", async () => {
    recordBuild(SID, "pumpkin/index.html", "<h1>x</h1>");
    const r = await get(["pumpkin"]);
    expect(r.status).toBe(308);
    expect(r.headers.get("location")).toBe(`https://app.test/preview/${SID}/pumpkin/`);
  });
  it("a missing path lists what was built", async () => {
    recordBuild(SID, "pumpkin/index.html", "<h1>x</h1>");
    const r = await get(["nope.html"]);
    expect(r.status).toBe(404);
    expect(await r.text()).toContain(`/preview/${SID}/pumpkin/index.html`);
  });
  it("refuses an id that is not a conversation id", async () => {
    const r = await GET(new Request("https://app.test/preview/..%2F/x"), { params: Promise.resolve({ sid: "../", path: ["x"] }) });
    expect(r.status).toBe(404);
  });
});
