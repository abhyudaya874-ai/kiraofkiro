import { describe, expect, it } from "vitest";
import { besideMentions, mentionedWinners } from "./mentions";

const ids = (t: string) => mentionedWinners(t).map((w) => w.id);

describe("@mentions of winners", () => {
  it("are read by id, by name, with a space typed inside the name, and one letter off", () => {
    expect(ids("@interactionkit, @spookbnb")).toEqual(["interactionkit", "spookbnb"]);
    expect(ids("@interaction kit and @spookybnb")).toEqual(["interactionkit", "spookbnb"]);
    expect(ids("@grim-repo")).toEqual(["grimrepo"]);
    expect(ids("@spookbnb @spookbnb")).toEqual(["spookbnb"]);
  });

  it("ignore what is not a winner: an email, a short word, a near miss of two winners", () => {
    expect(ids("mail me at a@spookbnb.com")).toEqual([]);
    expect(ids("@home @team")).toEqual([]);
    expect(ids("@library")).toEqual([]);
  });

  it("leave behind what else the person asked", () => {
    expect(besideMentions("@interactionkit, @spookbnb")).toBe("");
    expect(besideMentions("@interaction kit + @spookybnb please")).toBe("");
    expect(besideMentions("@spookbnb but for vampires")).toBe("but for vampires");
    expect(besideMentions("tell me about @faxi")).toBe("tell me about");
  });
});
