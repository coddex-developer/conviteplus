import {test,expect} from "@playwright/test";

test("public pages have defensive headers and an observable, nonblocking CSP",async({page},info)=>{
 const violations=new Set<string>();
 await page.exposeFunction("recordCspDirective",(directive:string)=>{if(/^[a-z-]{1,60}$/.test(directive))violations.add(directive);});
 await page.addInitScript(()=>document.addEventListener("securitypolicyviolation",event=>{
  // Capture directives only; never report a URL, source sample or user data.
  void (window as unknown as {recordCspDirective:(s:string)=>Promise<void>}).recordCspDirective(event.effectiveDirective);
 }));
 const response=await page.goto("/ingressos");
 expect(response?.status()).toBe(200);
 const headers=response?.headers()??{};
 expect(headers["x-content-type-options"]).toBe("nosniff");
 expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
 expect(headers["permissions-policy"]).toContain("camera=()");
 expect(headers["content-security-policy-report-only"]).toContain("object-src 'none'");
 expect(headers["content-security-policy-report-only"]).not.toContain("unsafe-inline");
 await expect(page.getByRole("link",{name:/Evento CI ConvitePlus/})).toBeVisible();
 await page.getByRole("link",{name:/Evento CI ConvitePlus/}).click();
 await expect(page.getByRole("heading",{name:"Evento CI ConvitePlus"})).toBeVisible();
 await info.attach("csp-report-only-directives",{body:JSON.stringify([...violations].sort()),contentType:"application/json"});
});
test("existing gate camera and invitation referrer policies are preserved",async({request})=>{
 const id="650000000000000000000001";
 for(const path of ["/portaria/"+id,"/organizador/eventos/"+id+"/portaria"]){
  const response=await request.get(path,{maxRedirects:0});
  expect(response.headers()["permissions-policy"]).toContain("camera=(self)");
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
 }
 const invite=await request.get("/convite/"+id,{maxRedirects:0});
 expect(invite.headers()["referrer-policy"]).toBe("no-referrer");
});
