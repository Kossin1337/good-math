import { describe, expect, it } from "vitest";
import { classifyDevice, classifySource, isBot, slug } from "./classify";

const own = "goodmath.pl";

describe("classifySource", () => {
  it("prefers utm_source, then ad ids, then the referrer", () => {
    expect(classifySource("?utm_source=Ulotka Żoliborz&gclid=1", "https://www.google.com/", own)).toBe("ulotka-zoliborz");
    expect(classifySource("?gclid=abc", "https://www.google.com/", own)).toBe("google-ads");
    expect(classifySource("", "https://www.google.pl/", own)).toBe("google");
    expect(classifySource("?fbclid=1", "", own)).toBe("facebook");
  });
  it("maps social redirect hosts and keeps unknown hosts readable", () => {
    expect(classifySource("", "https://l.facebook.com/l.php", own)).toBe("facebook");
    expect(classifySource("", "https://l.instagram.com/", own)).toBe("instagram");
    expect(classifySource("", "https://www.e-korepetycje.net/x", own)).toBe("e-korepetycje.net");
  });
  it("treats empty, malformed and own-site referrers as direct", () => {
    expect(classifySource("", "", own)).toBe("direct");
    expect(classifySource("", "not a url", own)).toBe("direct");
    expect(classifySource("", "https://goodmath.pl/admin", own)).toBe("direct");
  });
  it("is not fooled by lookalike hosts", () => {
    expect(classifySource("", "https://notgoogle.com/", own)).toBe("notgoogle.com");
  });
});

describe("device, bot, slug", () => {
  it("classifies", () => {
    expect(classifyDevice(390, true)).toBe("mobile");
    expect(classifyDevice(820, true)).toBe("tablet");
    expect(classifyDevice(1366, false)).toBe("desktop");
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBot("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0)")).toBe(false);
    expect(slug("x".repeat(90))).toHaveLength(40);
  });
});
