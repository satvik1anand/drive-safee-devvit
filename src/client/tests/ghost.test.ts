import { describe, it, expect } from 'vitest';

// Constants from the game
const BASE_SPEED = 20;
const INITIAL_SPEED_LIMIT_KMH = 60;
const SPEED_UNIT_TO_KMH = 3;
const AUTO_ACCEL_RATE = 2.0;
const BRAKE_MAX_RATE = 10.0;
const ACCEL_EXTRA_FRACTION = 0.5;

class MockGhost {
  speedLimitInternal = INITIAL_SPEED_LIMIT_KMH / SPEED_UNIT_TO_KMH;
  ghostSpeed = BASE_SPEED;
  ghostDistance = 0;
  ghostLane = 1;
  ghostHoldRegion: 'brake' | 'accel' | null = null;
  ghostNextEventIdx = 0;
  ghostCrashed = false;
  challengeGhostData: Array<{ d: number, a: string }> = [];

  constructor(events: Array<{ d: number, a: string }>) {
    this.challengeGhostData = events;
  }

  update(delta: number) {
    const gdt = delta / 1000;
    const maxSpeed = this.speedLimitInternal * (1 + ACCEL_EXTRA_FRACTION);
    
    if (this.ghostCrashed) {
      this.ghostSpeed = 0;
    } else if (this.ghostHoldRegion === 'brake') {
       this.ghostSpeed = Math.max(0.5, this.ghostSpeed - BRAKE_MAX_RATE);
    } else if (this.ghostHoldRegion === 'accel') {
       this.ghostSpeed = Math.min(maxSpeed, this.ghostSpeed + AUTO_ACCEL_RATE * 1.5);
    } else {
       if (this.ghostSpeed < this.speedLimitInternal) {
         this.ghostSpeed = Math.min(this.speedLimitInternal, this.ghostSpeed + AUTO_ACCEL_RATE);
       } else if (this.ghostSpeed > this.speedLimitInternal) {
         this.ghostSpeed = Math.max(this.speedLimitInternal, this.ghostSpeed - AUTO_ACCEL_RATE * 0.5);
       }
    }
    
    this.ghostDistance += this.ghostSpeed * gdt * 10;
    
    while (this.ghostNextEventIdx < this.challengeGhostData.length) {
      const ev = this.challengeGhostData[this.ghostNextEventIdx];
      if (!ev || ev.d > this.ghostDistance) break;
      
      if (ev.a === 'lane_left' && this.ghostLane > 0) {
        this.ghostLane--;
      } else if (ev.a === 'lane_right' && this.ghostLane < 2) {
        this.ghostLane++;
      } else if (ev.a === 'brake_start') {
        this.ghostHoldRegion = 'brake';
      } else if (ev.a === 'brake_end') {
        if (this.ghostHoldRegion === 'brake') this.ghostHoldRegion = null;
      } else if (ev.a === 'accel_start') {
        this.ghostHoldRegion = 'accel';
      } else if (ev.a === 'accel_end') {
        if (this.ghostHoldRegion === 'accel') this.ghostHoldRegion = null;
      } else if (ev.a === 'crash') {
        this.ghostSpeed = 0;
        this.ghostCrashed = true;
      }
      
      this.ghostNextEventIdx++;
    }
  }
}

describe('Ghost Logic Tests', () => {
  it('should auto-accelerate up to the speed limit', () => {
    const ghost = new MockGhost([]);
    // Force ghost speed below speed limit to test acceleration
    ghost.ghostSpeed = 10; 
    ghost.update(1000); // 1 second
    expect(ghost.ghostSpeed).toBeGreaterThan(10);
    expect(ghost.ghostSpeed).toBeLessThanOrEqual(ghost.speedLimitInternal);
  });

  it('should process lane changes exactly at distance thresholds', () => {
    const ghost = new MockGhost([
      { d: 50, a: 'lane_left' },
      { d: 100, a: 'lane_right' }
    ]);
    
    // Ghost speed is initially 20. 
    // update(240) -> gdt = 0.24 -> dist += 20 * 0.24 * 10 = 48
    ghost.update(240);
    expect(ghost.ghostDistance).toBeCloseTo(48, 1);
    expect(ghost.ghostLane).toBe(1); // default lane
    
    // Cross 50 -> update(20) -> dist += 4 -> dist = 52
    ghost.update(20); 
    expect(ghost.ghostDistance).toBeCloseTo(52, 1);
    expect(ghost.ghostLane).toBe(0);
    
    // Cross 100 -> update(250) -> dist += 50 -> dist = 102
    ghost.update(250);
    expect(ghost.ghostDistance).toBeCloseTo(102, 1);
    expect(ghost.ghostLane).toBe(1);
  });

  it('should apply braking and reduce speed', () => {
    const ghost = new MockGhost([
      { d: 10, a: 'brake_start' },
      { d: 500, a: 'brake_end' }
    ]);
    
    ghost.update(100); // 100ms -> dist = 20. Crosses 10, triggers brake_start
    expect(ghost.ghostHoldRegion).toBe('brake');
    expect(ghost.ghostSpeed).toBe(20); // Not applied until next frame
    
    ghost.update(100); // applies brake
    expect(ghost.ghostSpeed).toBe(20 - BRAKE_MAX_RATE); 
  });
  
  it('should not let ghost lane go out of bounds', () => {
    const ghost = new MockGhost([
      { d: 10, a: 'lane_left' },
      { d: 20, a: 'lane_left' } // attempt to go off the road
    ]);
    ghost.update(200); // dist = 40, crosses both thresholds
    expect(ghost.ghostLane).toBe(0); // capped at 0
  });

  it('should stop ghost completely on crash and prevent re-acceleration', () => {
    const ghost = new MockGhost([{ d: 10, a: 'crash' }]);
    
    // Force cross threshold
    ghost.update(100); // dist = 20, crash triggers
    expect(ghost.ghostSpeed).toBe(0);
    expect(ghost.ghostCrashed).toBe(true);
    
    // Next update should NOT accelerate
    ghost.update(100);
    expect(ghost.ghostSpeed).toBe(0);
  });
});
