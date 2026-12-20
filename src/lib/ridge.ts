// Ridge fits for net rating (netRating.ts) and adjusted defense (playerDefense.ts).

/** Solves A x = b for a symmetric positive definite A (Cholesky), and gives A's inverse too. */
export function solve(A: number[][], b: number[]): { x: number[]; inv: number[][] } {
  const n = b.length
  const L = A.map(() => new Array<number>(n).fill(0))
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i][j]
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]
      L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j]
    }
  const back = (v: number[]) => {
    const y = new Array<number>(n)
    for (let i = 0; i < n; i++) { let s = v[i]; for (let k = 0; k < i; k++) s -= L[i][k] * y[k]; y[i] = s / L[i][i] }
    const x = new Array<number>(n)
    for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]; x[i] = s / L[i][i] }
    return x
  }
  const cols = Array.from({ length: n }, (_, j) => back(Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))))
  return { x: back(b), inv: cols }
}
