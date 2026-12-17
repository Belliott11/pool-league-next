// The court drawings' shared measures. A shot's spot (shotLocation) is 0..100 across and 0..100 up the pool from the shooting team's
// own net. The 3-point line is a straight line across the pool 60% of the way from the net (Poolean's rules drawing, the game replay),
// not an arc: every logged 2 sits short of it and every 3 beyond it (court.test.ts checks that on the live data).
export const THREE_LINE = 60
