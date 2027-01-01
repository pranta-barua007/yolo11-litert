import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NUM_POSE_KEYPOINTS } from "@/lib/yolo/constants";
import type { Detection, Keypoint } from "@/lib/yolo/types";
import {
  createAthleteTrackerState,
  lockAthleteAtPoint,
  matchAthlete,
} from "./athlete-tracker";
import { ATHLETE_MAX_MISSED_FRAMES } from "./constants";

function makePoseDetection(
  id: number,
  box: [number, number, number, number]
): Detection {
  const keypoints: Keypoint[] = Array.from(
    { length: NUM_POSE_KEYPOINTS },
    () => ({
      x: box[0] + box[2] * 0.5,
      y: box[1] + box[3] * 0.5,
      score: 0.9,
    })
  );

  return {
    id,
    box,
    classIndex: 0,
    label: "person",
    score: 0.92,
    keypoints,
  };
}

describe("athlete-tracker", () => {
  const frameWidth = 640;
  const frameHeight = 480;

  it("ignores non-pose detections and locks the largest centered athlete", () => {
    const nonPose: Detection = {
      id: 1,
      box: [200, 40, 240, 400],
      classIndex: 0,
      label: "person",
      score: 0.95,
    };
    const edgeBystander = makePoseDetection(2, [10, 80, 120, 280]);
    const centerAthlete = makePoseDetection(3, [240, 60, 160, 360]);
    const smallCenter = makePoseDetection(4, [290, 180, 60, 120]);

    const initial = createAthleteTrackerState();
    const result = matchAthlete(
      initial,
      [nonPose, edgeBystander, centerAthlete, smallCenter],
      frameWidth,
      frameHeight
    );

    assert.equal(result.athlete?.id, 3);
    assert.equal(result.bystanderCount, 2);
    assert.deepEqual(
      result.bystanders.map((b) => b.id).sort((a, b) => a - b),
      [2, 4]
    );
    assert.deepEqual(result.nextState.lockedBox, [240, 60, 160, 360]);
    assert.equal(result.nextState.missedFrames, 0);
  });

  it("keeps lock on the tracked athlete as they move and ignores closer or larger bystanders", () => {
    const athleteFrame1 = makePoseDetection(1, [240, 80, 140, 320]);
    const bystander = makePoseDetection(2, [440, 40, 180, 400]);

    const acquired = matchAthlete(
      createAthleteTrackerState(),
      [athleteFrame1],
      frameWidth,
      frameHeight
    );
    assert.equal(acquired.athlete?.id, 1);

    const athleteMoved = makePoseDetection(10, [260, 130, 145, 270]);
    const tracked = matchAthlete(
      acquired.nextState,
      [bystander, athleteMoved],
      frameWidth,
      frameHeight
    );

    assert.equal(tracked.athlete?.id, 10);
    assert.equal(tracked.bystanderCount, 1);
    assert.equal(tracked.bystanders[0].id, 2);
  });

  it("matches a fast-moving athlete by centroid proximity even when IoU drops below threshold", () => {
    const start = makePoseDetection(1, [100, 150, 80, 160]);
    const acquired = matchAthlete(
      createAthleteTrackerState(),
      [start],
      frameWidth,
      frameHeight
    );

    const shifted = makePoseDetection(2, [195, 150, 80, 160]);
    const tracked = matchAthlete(
      acquired.nextState,
      [shifted],
      frameWidth,
      frameHeight
    );

    assert.equal(tracked.athlete?.id, 2);
    assert.equal(tracked.nextState.missedFrames, 0);
  });

  it("never falls back to a far bystander when the locked athlete disappears and clears lock after max missed frames", () => {
    const leftAthlete = makePoseDetection(1, [40, 80, 110, 300]);
    const farBystander = makePoseDetection(2, [480, 80, 130, 320]);

    let state = matchAthlete(
      createAthleteTrackerState(),
      [leftAthlete],
      frameWidth,
      frameHeight
    ).nextState;

    for (let frame = 1; frame < ATHLETE_MAX_MISSED_FRAMES; frame++) {
      const result = matchAthlete(
        state,
        [farBystander],
        frameWidth,
        frameHeight
      );
      assert.equal(result.athlete, null);
      assert.equal(result.bystanderCount, 1);
      assert.equal(result.nextState.missedFrames, frame);
      assert.notEqual(result.nextState.lockedBox, null);
      state = result.nextState;
    }

    const cleared = matchAthlete(
      state,
      [farBystander],
      frameWidth,
      frameHeight
    );
    assert.equal(cleared.athlete, null);
    assert.equal(cleared.nextState.lockedBox, null);
    assert.equal(cleared.nextState.missedFrames, 0);

    const reacquired = matchAthlete(
      cleared.nextState,
      [farBystander],
      frameWidth,
      frameHeight
    );
    assert.equal(reacquired.athlete?.id, 2);
  });

  it("switches athlete lock explicitly when clicking inside a pose person box", () => {
    const large = makePoseDetection(1, [100, 50, 300, 380]);
    const nested = makePoseDetection(2, [180, 120, 100, 200]);
    const nonPose: Detection = {
      id: 3,
      box: [450, 100, 100, 200],
      classIndex: 0,
      label: "person",
      score: 0.9,
    };

    const lockedNested = lockAthleteAtPoint([large, nested, nonPose], 220, 200);
    assert.deepEqual(lockedNested, {
      lockedBox: [180, 120, 100, 200],
      missedFrames: 0,
    });

    const lockedLarge = lockAthleteAtPoint([large, nested, nonPose], 120, 80);
    assert.deepEqual(lockedLarge, {
      lockedBox: [100, 50, 300, 380],
      missedFrames: 0,
    });

    assert.equal(lockAthleteAtPoint([large, nested, nonPose], 490, 180), null);
    assert.equal(lockAthleteAtPoint([large, nested, nonPose], 20, 20), null);
  });
});
