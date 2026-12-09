"use client";

/* Frozen invitation SVG paths; application UI uses Lucide.
MIT License

Copyright (c) 2025 Hugeicons

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

import { createContext, createElement, useContext, type ReactNode } from "react";

const InvitationIconsContext = createContext(false);
export function PreserveInvitationIcons({children}: {children: ReactNode}) { return <InvitationIconsContext.Provider value>{children}</InvitationIconsContext.Provider>; }
export function useInvitationIcons() { return useContext(InvitationIconsContext); }

const paths = {
  close: [["path",{"d":"M18.9991 19L5 5.00098","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M19 5L5.00092 18.999","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"1"}]],
  success: [["path",{"d":"M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12Z","stroke":"currentColor","strokeWidth":"1.5","key":"0"}],["path",{"d":"M8 12.5L10.5 15L16 9","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"1"}]],
  info: [["circle",{"cx":"12","cy":"12","r":"10","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M12 16V12","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"1"}],["path",{"d":"M12.125 8.25H12M12.25 8.25C12.25 8.11193 12.1381 8 12 8C11.8619 8 11.75 8.11193 11.75 8.25C11.75 8.38807 11.8619 8.5 12 8.5C12.1381 8.5 12.25 8.38807 12.25 8.25Z","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"2"}]],
  warning: [["path",{"d":"M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M12 9V13","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"1"}],["path",{"d":"M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"2"}]],
  error: [["path",{"d":"M15.5 8.5L12 12M12 12L8.5 15.5M12 12L15.5 15.5M12 12L8.5 8.5","stroke":"currentColor","strokeLinecap":"round","strokeLinejoin":"round","strokeWidth":"1.5","key":"0"}],["circle",{"cx":"12","cy":"12","r":"10","stroke":"currentColor","strokeWidth":"1.5","key":"1"}]],
  loading: [["path",{"d":"M12 3V6","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"0"}],["path",{"d":"M12 18V21","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"1"}],["path",{"d":"M21 12L18 12","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"2"}],["path",{"d":"M6 12L3 12","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"3"}],["path",{"d":"M18.3635 5.63672L16.2422 7.75804","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"4"}],["path",{"d":"M7.75804 16.2422L5.63672 18.3635","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"5"}],["path",{"d":"M18.3635 18.3635L16.2422 16.2422","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"6"}],["path",{"d":"M7.75804 7.75804L5.63672 5.63672","stroke":"currentColor","strokeLinecap":"round","strokeWidth":"1.5","key":"7"}]],
} as const;

export function InvitationIcon({name,className=""}: {name: keyof typeof paths; className?: string}) {
  return <svg xmlns="http://www.w3.org/2000/svg" width={24} height={24} viewBox="0 0 24 24" fill="none" color="currentColor" className={className} strokeWidth={2} stroke="currentColor">{paths[name].map(([tag,attrs]) => createElement(tag,{...attrs,strokeWidth:2,stroke:"currentColor",key:attrs.key}))}</svg>;
}
