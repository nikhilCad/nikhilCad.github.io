export interface Blow { reach: number; halfAngle: number; damage: number; knockback: number; /** Breaks the wind-up of a common monster. */ staggers?: boolean; /** Turns an attack aside. 1 is the normal time window. */ parry?: number; /** Multiplies the damage to a monster that was parried. */ riposte?: number }

/** The first two swings push little, so that the next one can still reach. The slam ends the combo. */
const LIGHT: Blow = { reach: 118, halfAngle: 1.25, damage: 10, knockback: 230 };
export const COMBO: Blow[] = [LIGHT, LIGHT, { reach: 150, halfAngle: 1.4, damage: 22, knockback: 640 }];

/** How heavy a hit looks and pushes. It stops growing, so that high levels do not fill the screen. */
export const heft = (damage: number) => Math.min(8, (damage / 10) ** 0.7);
