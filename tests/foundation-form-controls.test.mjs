import {test,expect} from "vitest";
import {validCivilDate,monthDays,moveMonth,moveDay} from "@/components/ui/foundation/calendar-date";
import {validateImageFile} from "@/components/ui/foundation/image-file";
test("calendar uses civil dates and leap years independently of timezone",()=>{
 expect(validCivilDate("2030-02-30")).toBe(false);
 expect(validCivilDate("2028-02-29")).toBe(true);
 expect(monthDays("2028-02").filter(Boolean)).toHaveLength(29);
 expect(moveMonth("2030-12",1)).toBe("2031-01");
 expect(moveDay("2030-06-30",1)).toBe("2030-07-01");
 expect(moveDay("2030-06-01",-1,"2030-06-01","2030-08-31")).toBe("2030-06-01");
});
test("image file checks reject spoofed MIME, excessive size and unsupported formats",async()=>{
 const png=new File([Uint8Array.from([137,80,78,71,13,10,26,10])],"test.png",{type:"image/png"});
 expect(await validateImageFile(png)).toBeNull();
 expect(await validateImageFile(png,4)).not.toBeNull();
 expect(await validateImageFile(new File(["fake"],"fake.png",{type:"image/png"}))).not.toBeNull();
 expect(await validateImageFile(new File(["<svg/>"],"a.svg",{type:"image/svg+xml"}))).not.toBeNull();
});
