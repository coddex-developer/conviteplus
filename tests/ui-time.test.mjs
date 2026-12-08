import {test,expect} from "vitest";
import {validTime,timeError} from "@/lib/ui-time";
test("custom time control preserves 24-hour ISO values, required and min/max",()=>{
 for(const value of ["00:00","09:05","23:59"])expect(validTime(value)).toBe(true);
 for(const value of ["24:00","12:60","9:05","", "12:00:00"])expect(validTime(value)).toBe(false);
 expect(timeError("",false)).toBe("");
 expect(timeError("",true)).toBe("Selecione um horário.");
 expect(timeError("09:00",true,"09:00","10:00")).toBe("");
 expect(timeError("08:59",true,"09:00","10:00")).not.toBe("");
 expect(timeError("10:01",true,"09:00","10:00")).not.toBe("");
});
