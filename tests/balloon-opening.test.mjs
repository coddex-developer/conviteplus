import {test,expect} from "vitest";
import {BALLOON_COUNT,balloonSegmentHit,recordBalloonPop} from "@/lib/balloon-opening";

test("a swipe crossing a balloon counts even if both endpoints are outside",()=>{
  const balloon={left:100,top:80,width:80,height:100};
  expect(balloonSegmentHit({x:20,y:130},{x:250,y:130},balloon)).toBe(true);
  expect(balloonSegmentHit({x:20,y:70},{x:250,y:70},balloon)).toBe(false);
  expect(balloonSegmentHit({x:140,y:130},{x:140,y:130},balloon)).toBe(true);
  expect(balloonSegmentHit({x:100,y:80},{x:100,y:80},balloon)).toBe(false);
  expect(balloonSegmentHit({x:140,y:130},{x:140,y:130},{...balloon,width:0})).toBe(false);
});

test("only five unique valid balloons can be popped",()=>{
  let popped=[];
  for(const id of [3,0,3,-1,4,9,2,1,1])popped=recordBalloonPop(popped,id);
  expect(popped).toEqual([3,0,4,2,1]);
  expect(popped.length).toBe(BALLOON_COUNT);
  expect(recordBalloonPop(popped,1)).toBe(popped);
});
