/**
 * 校园路网与 Floyd：节点/边来自 config.route，缺省用论文 §8.3 的 14 节点矩阵。
 * 距离单位「百米」，与论文一致。
 */
const DEFAULT_NODES = [
  { id: 1, name: '北区1栋' }, { id: 2, name: '北区2栋' }, { id: 3, name: '北区3栋' },
  { id: 4, name: '北区4栋' }, { id: 5, name: '北区驿站' }, { id: 6, name: '北区6栋' },
  { id: 7, name: '北区7栋' }, { id: 8, name: '北区8栋' }, { id: 9, name: '北区9栋' },
  { id: 10, name: '图书馆' }, { id: 11, name: '实验楼' }, { id: 12, name: '北区12栋' },
  { id: 13, name: '北区13栋' }, { id: 14, name: '北区14栋' }
];

const DEFAULT_EDGES = [
  { u: 1, v: 2, w: 2.5 }, { u: 2, v: 3, w: 7.5 }, { u: 2, v: 5, w: 4.0 }, { u: 2, v: 9, w: 6.5 },
  { u: 3, v: 4, w: 4.0 }, { u: 4, v: 5, w: 6.5 }, { u: 4, v: 11, w: 3.0 }, { u: 5, v: 8, w: 7.0 },
  { u: 5, v: 10, w: 1.5 }, { u: 6, v: 7, w: 4.0 }, { u: 6, v: 10, w: 3.0 }, { u: 7, v: 8, w: 2.5 },
  { u: 10, v: 12, w: 3.5 }, { u: 11, v: 12, w: 5.5 }, { u: 11, v: 14, w: 5.0 },
  { u: 12, v: 13, w: 4.5 }, { u: 13, v: 14, w: 7.0 }
];

const N = 14;

/** 全源最短路（14 节点，2744 次比较，毫秒级） */
function floyd(edges) {
  const D = [];
  for (let i = 0; i <= N; i++) {
    D.push(new Array(N + 1).fill(Infinity));
    D[i][i] = 0;
  }
  (edges || DEFAULT_EDGES).forEach(e => {
    D[e.u][e.v] = e.w;
    D[e.v][e.u] = e.w;
  });
  for (let k = 1; k <= N; k++) {
    for (let i = 1; i <= N; i++) {
      for (let j = 1; j <= N; j++) {
        if (D[i][k] + D[k][j] < D[i][j]) D[i][j] = D[i][k] + D[k][j];
      }
    }
  }
  return D;
}

/** 还原 UV 之间的节点序列 */
function pathOf(D, edges, u, v) {
  if (u === v) return [u];
  const adj = {};
  for (let i = 1; i <= N; i++) adj[i] = [];
  (edges || DEFAULT_EDGES).forEach(e => { adj[e.u].push([e.v, e.w]); adj[e.v].push([e.u, e.w]); });
  // 沿 D 下降方向贪心回溯：每步找一个邻居 k 使 D[u][k] + w(k,v) == D[u][v]
  const seq = [u];
  let cur = u;
  let guard = 0;
  while (cur !== v && guard++ < N) {
    const next = adj[cur].find(([k, w]) => Math.abs(D[cur][k] + 0 - D[cur][k]) === 0 && Math.abs(D[k][v] + w - D[cur][v]) < 1e-9);
    if (!next) break;
    cur = next[0];
    seq.push(cur);
  }
  return seq;
}

/** 最近邻 + 2-opt：从 start 出发串起 targets */
function planRoute(start, targets, D) {
  const seq = [start];
  const left = targets.slice();
  while (left.length) {
    const cur = seq[seq.length - 1];
    left.sort((a, b) => D[cur][a] - D[cur][b]);
    seq.push(left.shift());
  }
  let improved = true;
  let guard = 0;
  while (improved && guard++ < 40) {
    improved = false;
    for (let i = 1; i < seq.length - 1; i++) {
      for (let j = i + 1; j < seq.length - 1; j++) {
        const before = D[seq[i - 1]][seq[i]] + D[seq[j]][seq[j + 1]];
        const after = D[seq[i - 1]][seq[j]] + D[seq[i]][seq[j + 1]];
        if (after < before - 1e-9) {
          const seg = seq.slice(i, j + 1).reverse();
          seq.splice.apply(seq, [i, j - i + 1].concat(seg));
          improved = true;
        }
      }
    }
  }
  let dist = 0;
  for (let i = 1; i < seq.length; i++) dist += D[seq[i - 1]][seq[i]];
  return { seq, dist: Math.round(dist * 10) / 10 };
}

module.exports = { floyd, planRoute, pathOf, DEFAULT_NODES, DEFAULT_EDGES };
