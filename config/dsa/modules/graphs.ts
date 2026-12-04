import type { DsaModule } from "../types";

export const graphsModule: DsaModule = {
  slug: "graphs",
  order: 15,
  part: 3,
  partTitle: "Advanced",
  title: "Graphs",
  description: "BFS, DFS, topological sort, shortest paths, MST, union-find.",
  kind: "lesson",
  story:
    "Graphs model relationships: networks, dependencies, routes. Most 'hard' problems are graph problems in disguise.",
  chapters: [
    {
      slug: "representation",
      title: "Representation",
      lessonSlug: "representation",
    },
    { slug: "traversals", title: "BFS & DFS", lessonSlug: "traversals" },
    {
      slug: "shortest-paths",
      title: "Shortest paths",
      lessonSlug: "shortest-paths",
    },
    {
      slug: "mst-uf",
      title: "MST & union-find",
      lessonSlug: "mst-and-union-find",
    },
  ],
  lessons: [
    {
      slug: "representation",
      title: "Graph representation",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A social network stores who follows whom; a navigation service stores which road connects which junction. Both are graphs, but their shapes are opposite. The social graph has millions of nodes and a modest number of edges per node; the road graph is sparse and weighted. A third service runs Kruskal over a cable inventory and needs the graph as a flat edge list, not as neighbours.</p>
            <p>The representation decides the cost of every operation that follows: iterating neighbours, checking whether an edge exists, and how much memory the graph occupies. Choosing the wrong one does not make the algorithm incorrect, but it can turn a linear scan into a quadratic one or exhaust memory before the first query. This lesson compares the three standard representations, shows the arithmetic that picks between them, and covers implicit graphs where edges are generated instead of stored.</p>
          `,
        },
        {
          kind: "concept",
          title: "Adjacency list: neighbours only",
          body: `
            <p>An adjacency list is an array of <code>n</code> lists. Entry <code>adj[u]</code> holds every neighbour of <code>u</code>. For a directed graph, each edge <code>u → v</code> appends <code>v</code> to <code>adj[u]</code>; for an undirected graph it also appends <code>u</code> to <code>adj[v]</code>, so each edge appears twice.</p>
            <p>Trace <code>n = 3</code> with undirected edges <code>0-1</code> and <code>1-2</code>. <code>adj[0] = [1]</code>, <code>adj[1] = [0, 2]</code>, <code>adj[2] = [1]</code>. Iterating the neighbours of 1 costs two steps, and the storage is seven integers: three list slots plus four entries, because each undirected edge is stored in both directions. On a graph with <code>V</code> nodes and <code>E</code> edges the space is <code>O(V + E)</code> directed and <code>O(V + 2E) = O(V + E)</code> undirected.</p>
            <p>Neighbour iteration is <code>O(deg(u))</code>, which is optimal because the algorithm has to look at each neighbour anyway. Edge lookup <code>u-v</code> is <code>O(deg(u))</code> — a linear scan of the list — unless a hash set is used inside each entry, which adds memory and constant factors. Building from an edge list is <code>O(E)</code>, and sorting each list afterwards costs <code>O(E log E)</code> but makes traversal order deterministic, which matters for reproducible tests.</p>
            <p>The representation handles isolated nodes naturally: they have empty lists. It also handles multi-edges by storing duplicates, which is either a feature (parallel roads) or a bug (the input had duplicates), and the algorithm must decide which. Self-loops append the node to its own list once per direction, so an undirected self-loop appears twice.</p>
          `,
        },
        {
          kind: "concept",
          title: "Adjacency matrix: every pair",
          body: `
            <p>An adjacency matrix is a <code>V × V</code> table where <code>matrix[u][v]</code> is 1 or the edge weight. Edge lookup is <code>O(1)</code>: one indexed access. Iterating the neighbours of <code>u</code> is <code>O(V)</code> regardless of degree, because the only way to find the non-zero entries is to scan the row.</p>
            <p>The space is <code>O(V²)</code>, and the constant is brutal. A graph with 10,000 nodes needs 100 million cells. Even at four bytes per cell — a lower bound, before any object overhead — that is 400 MB for a graph that might have only 50,000 edges. The same graph as an undirected adjacency list stores 100,000 entries, roughly a thousandth of the memory. The matrix is only defensible when the graph is dense, meaning <code>E</code> is a constant fraction of <code>V²</code>, or when the algorithm itself is <code>O(V²)</code> and needs the constant-time lookup.</p>
            <p>Floyd-Warshall is the canonical example: it iterates every pair through every possible intermediate node, so it already pays <code>O(V³)</code> and the matrix is the natural storage. Dense Prim is similar: an <code>O(V²)</code> implementation with an array of best-known weights pairs well with a matrix. For BFS, DFS or Dijkstra on a sparse graph, the matrix is pure overhead.</p>
            <p>Undirected matrices are symmetric, so half the cells are redundant. A triangular packing saves half the memory at the cost of index arithmetic; a sparse matrix library can do better, but at that point an adjacency list is usually the simpler answer. Weighted graphs store the weight in the cell and use a sentinel — zero, infinity, or a separate boolean — for "no edge". The sentinel choice leaks into every algorithm, so pick it once.</p>
          `,
        },
        {
          kind: "concept",
          title: "Edge lists and implicit graphs",
          body: `
            <p>An edge list is an array of triples <code>[u, v, w]</code>. It is the smallest representation — <code>O(E)</code> space — and the natural input for Kruskal, which sorts all edges by weight and never needs neighbour iteration. Bellman-Ford also takes an edge list: it relaxes every edge <code>V - 1</code> times, so adjacency is not required. The cost is that neighbour queries are <code>O(E)</code>: to find what leaves <code>u</code>, scan the whole list. Edge lists are a batch representation, not an interactive one.</p>
            <p>Some graphs are never stored at all. A grid is a graph whose nodes are cells and whose edges connect orthogonal neighbours. Generating the neighbours of <code>(r, c)</code> is four bounds checks — up, down, left, right — so the "representation" is the grid plus a function. The same idea covers word-ladder graphs, where neighbours are generated by changing one letter and checking a dictionary, and state-space search, where the graph is the set of reachable configurations.</p>
            <p>Implicit graphs trade memory for computation. The full graph may have <code>V</code> nodes and <code>E</code> edges that are never materialised; BFS still runs in <code>O(V + E)</code> time, but the constant includes neighbour generation, which can be much larger than reading a stored list. A grid's <code>E</code> is at most <code>4V</code>, so the traversal is linear in the number of cells. A word ladder's branching factor is <code>25 × word length</code>, which is the number the complexity actually depends on.</p>
            <p>The failure mode of implicit graphs is duplicate generation: the same neighbour is produced from several paths. The visited set must be keyed by node identity — the cell coordinates, the word — not by the path that reached it. That is the same visited discipline as an explicit graph, applied to generated nodes.</p>
          `,
        },
        {
          kind: "concept",
          title: "Choosing, converting, and the arithmetic",
          body: `
            <p>The decision is driven by density and by the dominant operation. If the algorithm iterates neighbours — BFS, DFS, Dijkstra, Prim — use a list. If it checks a specific pair repeatedly or runs an <code>O(V²)</code> dynamic program, use a matrix. If it processes edges in sorted order — Kruskal, Bellman-Ford — use an edge list. The threshold is not a fixed edge count: compare <code>E</code> with <code>V²</code>. For <code>V = 1,000</code>, a graph with 5,000 edges is sparse (list stores about 10,000 entries; matrix stores 1,000,000) while a graph with 500,000 edges is dense (both store about a million entries, and the matrix wins on lookup).</p>
            <p>Conversions are linear in the size of the source. Edge list to adjacency list is <code>O(E)</code>. Adjacency list to matrix is <code>O(V + E)</code> — walk every list once. Matrix to list is <code>O(V²)</code>, because every cell must be inspected. Converting back and forth inside a loop is a common accidental quadratic; convert once at the boundary and keep the chosen form.</p>
            <p>Directed and undirected are not a flag on the algorithm; they change the data. An undirected edge becomes two directed entries, and forgetting the reverse entry makes the graph silently directed — BFS still runs, it just reaches fewer nodes. Weighted edges store <code>[neighbour, weight]</code> pairs in the list, or the weight in the matrix cell. One-indexed input needs a decision at the boundary: either subtract one on ingestion or allocate <code>n + 1</code> slots and leave index 0 unused. Mixing the two conventions produces an off-by-one that usually manifests as a missing node.</p>
            <p>The last choice is object versus array. JavaScript objects keyed by node id stringify the keys, so <code>adj[1]</code> and <code>adj["1"]</code> collide, and numeric order is not preserved. Arrays indexed by integer are faster and predictable, but require every node id to be in <code>[0, n)</code>. If the input uses arbitrary ids, map them to dense indices first; that mapping is itself <code>O(V)</code> and removes a whole class of bugs.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Adjacency list: <code>O(V + E)</code> space, <code>O(deg)</code> neighbour iteration, <code>O(deg)</code> edge lookup, <code>O(E)</code> build. Adjacency matrix: <code>O(V²)</code> space, <code>O(V)</code> neighbour iteration, <code>O(1)</code> edge lookup, <code>O(V²)</code> build. Edge list: <code>O(E)</code> space, <code>O(E)</code> neighbour iteration, <code>O(1)</code> append, <code>O(E log E)</code> sort.</p>
            <p>The first failure is choosing a matrix for a sparse graph and running out of memory or spending all the time scanning zeros. The second is choosing a list for a dense graph and paying <code>O(deg)</code> for every edge check, turning a quadratic algorithm into a cubic one. The third is forgetting the reverse edge in an undirected list, which makes half the graph unreachable.</p>
            <p>The fourth is duplicate edges. In a matrix they overwrite; in a list they accumulate. If the algorithm assumes simple edges — for example, cycle detection with a parent pointer — duplicates can produce a false cycle. Deduplicate at ingestion if the input is untrusted, and say so in the function's contract.</p>
            <p>The fifth is the sentinel. A zero weight is a legitimate edge, so zero cannot mean "absent" in a weighted matrix unless the domain forbids zero weights. Use a separate boolean matrix, or <code>Infinity</code>, and handle it consistently in every relaxation. The sixth is indexing: one-indexed input against a zero-indexed array loses a node or reads <code>undefined</code>, which propagates silently through comparisons.</p>
          `,
        },
        {
          kind: "visual",
          title: "A graph",
          frames: [
            {
              id: "f1",
              kind: "graph",
              caption: "Graph: 1-2, 2-3, 1-3. Undirected.",
              state: {
                kind: "graph",
                nodes: [
                  { id: "1", label: "1" },
                  { id: "2", label: "2" },
                  { id: "3", label: "3" },
                ],
                edges: [
                  { from: "1", to: "2" },
                  { from: "2", to: "3" },
                  { from: "1", to: "3" },
                ],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Build an adjacency list and count edges",
          language: "javascript",
          starter: `function buildAdjList(n, edges) {
  // TODO: undirected list, one entry per direction, sorted for determinism.
  return [];
}

function edgeCount(adj) {
  // TODO: sum the degrees and divide by two.
  return 0;
}

console.log(buildAdjList(3, [[0, 1], [1, 2]]));
console.log(edgeCount([[1], [0, 2], [1]]));`,
          solution: `function buildAdjList(n, edges) {
  const adj = Array.from({ length: n }, () => []);
  for (const [u, v] of edges) {
    adj[u].push(v);
    adj[v].push(u);
  }
  for (const list of adj) list.sort((a, b) => a - b);
  return adj;
}

function edgeCount(adj) {
  let degreeSum = 0;
  for (const list of adj) degreeSum += list.length;
  return degreeSum / 2;
}

console.log(buildAdjList(3, [[0, 1], [1, 2]])); // [[1],[0,2],[1]]
console.log(edgeCount([[1], [0, 2], [1]])); // 2`,
          tests: [
            {
              input: "buildAdjList(3, [[0,1],[1,2]])",
              expected: "[[1],[0,2],[1]]",
            },
            { input: "buildAdjList(2, [])", expected: "[[],[]]" },
            { input: "buildAdjList(1, [])", expected: "[[]]" },
            { input: "buildAdjList(1, [[0,0]])", expected: "[[0,0]]" },
            { input: "edgeCount([[1],[0,2],[1]])", expected: "2" },
            { input: "edgeCount([[],[]])", expected: "0" },
            { input: "edgeCount([[0,0]])", expected: "1" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "For V = 20,000 and E = 40,000, compute the approximate storage of an adjacency list and a matrix (at four bytes per entry) and say which you would choose. Then explain why forgetting the reverse edge in an undirected list still lets BFS run without error.",
        },
        {
          kind: "recap",
          points: [
            "Adjacency list: O(V + E) space, neighbour iteration proportional to degree.",
            "Adjacency matrix: O(V²) space, O(1) edge lookup, O(V) neighbour iteration.",
            "Edge lists suit Kruskal and Bellman-Ford; implicit graphs generate neighbours on demand.",
            "Choose by density and dominant operation, convert once, and keep indexing conventions consistent.",
          ],
        },
      ],
      sources: [
        {
          label: "VisuAlgo — Graph Data Structure",
          url: "https://visualgo.net/en/graphds",
        },
        {
          label: "Princeton — 4.1 Undirected Graphs",
          url: "https://algs4.cs.princeton.edu/41graph/",
        },
      ],
      attribution:
        "Synthesis of VisuAlgo's graph data-structure visualisation and Princeton's undirected-graph notes, with the density arithmetic derived here.",
    },
    {
      slug: "traversals",
      title: "BFS & DFS",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A build system receives a list of package dependencies and must produce an order in which every package is built after the packages it depends on. A separate crawler receives a link graph and must report how many clicks separate each page from the home page. The first is a topological sort, the second is a breadth-first search, and both are graph traversals with different frontiers.</p>
            <p>BFS explores in rings: everything at distance one, then distance two, then distance three. DFS explores one path to its end before trying a sibling. The two orders answer different questions — shortest unweighted distance versus reachability, components and cycles — and both run in <code>O(V + E)</code> time. The details that decide correctness are when a node is marked visited, what the stack or queue holds, and what happens when the graph is disconnected.</p>
          `,
        },
        {
          kind: "concept",
          title: "BFS: the queue is the frontier",
          body: `
            <p>BFS starts at a source, marks it visited, and puts it in a queue. While the queue is not empty, dequeue a node, append it to the order, and enqueue every unvisited neighbour, marking each one visited at the moment it is enqueued. The visited-on-enqueue detail is not cosmetic: if nodes are marked when dequeued, the same node can be enqueued several times by different parents, and the queue grows beyond <code>V</code> entries.</p>
            <p>Trace the graph <code>0:[1,2]</code>, <code>1:[3,4]</code>, <code>2:[4]</code>, <code>3:[5]</code>, <code>4:[5]</code>, <code>5:[]</code>. Start 0, distance 0. Dequeue 0: enqueue 1 and 2 at distance 1. Dequeue 1: enqueue 3 and 4 at distance 2. Dequeue 2: 4 is already visited. Dequeue 3: enqueue 5 at distance 3. Dequeue 4: 5 visited. Dequeue 5. Order <code>0, 1, 2, 3, 4, 5</code>, distances <code>[0, 1, 1, 2, 2, 3]</code>.</p>
            <p>The invariant is that when a node is dequeued, its distance is final. Every enqueued node is at distance <code>d + 1</code> from the node that discovered it, and the queue processes all distance-<code>d</code> nodes before any distance-<code>d + 1</code> node. If a shorter path existed, it would have discovered the node at an earlier level, and the visited mark would have kept the later, longer discovery from entering the queue. That is the proof that BFS finds shortest paths in unweighted graphs — and the reason it does not for weighted graphs.</p>
            <p>A BFS tree records the parent that discovered each node. The path from the source to any node is the sequence of parents, and its length is the distance. Without the parent array the order is still correct, but the actual route is lost. If the problem asks for the path rather than the distance, allocate the parent array before the first enqueue.</p>
          `,
        },
        {
          kind: "concept",
          title: "DFS: the stack is the path",
          body: `
            <p>DFS follows one edge as far as possible, then backs up and tries the next branch. The recursive form marks a node on entry, recurses into each unvisited neighbour, and returns; the call stack holds the current path. The iterative form uses an explicit stack, but the order is only identical to the recursive version if neighbours are pushed in reverse, because a stack is last-in-first-out.</p>
            <p>On the same graph, starting at 0 and visiting neighbours in list order, DFS goes <code>0 → 1 → 3 → 5</code>, backs up to 3, backs up to 1, goes to 4, sees 5 already visited, backs up to 1 and 0, then visits 2, whose only neighbour 4 is visited. The preorder is <code>0, 1, 3, 5, 4, 2</code>; the finish order is <code>5, 3, 4, 1, 2, 0</code>. The preorder is the discovery order; the finish order is the order in which calls return, and it is the one topological sort uses.</p>
            <p>DFS answers reachability and structure: which nodes are in the same connected component, whether an undirected graph has a cycle, whether a directed graph is a DAG. It does not answer shortest paths. A DFS path to a node can be longer than the shortest path, and a DFS that reaches the target early may return a route that is not minimal. The traversal order is a property of the adjacency order, not of the graph's distances.</p>
            <p>Parent tracking distinguishes a cycle from the edge back to the parent. In an undirected graph, the neighbour that is the parent is expected and is not a cycle; any other visited neighbour is. In a directed graph, a visited neighbour is not enough — it may be in a finished component, which is fine. The directed test needs colours: white for unvisited, grey for on the current stack, black for finished. An edge to grey is a back edge and proves a cycle; an edge to black is a cross or forward edge and proves nothing.</p>
          `,
        },
        {
          kind: "concept",
          title: "Topological sort: Kahn and the finish order",
          body: `
            <p>A topological order lists every node so that every edge points forward. It exists exactly when the directed graph is acyclic. Kahn's algorithm computes indegrees, enqueues every node with indegree zero, and repeatedly removes a node, appends it to the order, and decrements the indegree of each out-neighbour, enqueuing any that reach zero. If the order contains fewer than <code>V</code> nodes, the remaining nodes are in a cycle.</p>
            <p>Trace edges <code>0→1</code>, <code>0→2</code>, <code>1→3</code>, <code>2→3</code>. Indegrees are <code>[0, 1, 1, 2]</code>. Enqueue 0. Remove 0: 1 and 2 reach zero, enqueue both. Remove 1: 3 drops to one. Remove 2: 3 reaches zero, enqueue. Remove 3. Order <code>0, 1, 2, 3</code>. On edges <code>0→1</code>, <code>1→0</code>, both indegrees are one, the queue starts empty, and the order is empty — the cycle is detected by the count, not by an exception.</p>
            <p>The DFS alternative runs a full DFS, appends each node to a list when its call finishes, and reverses the list. A node finishes only after every node reachable from it has finished, so in a DAG the reverse finish order puts every edge's source before its target. The same colouring that detects cycles also makes the finish order meaningful; on a cyclic graph the order is not a topological order at all.</p>
            <p>Both are <code>O(V + E)</code>. Kahn's algorithm is iterative, detects cycles without extra colour state, and produces an order that depends on the queue order. The DFS version is shorter to write recursively and gives a reverse postorder that is useful for other algorithms — strongly connected components, for example. Either is acceptable; the cycle check is mandatory in both.</p>
          `,
        },
        {
          kind: "concept",
          title: "Components, disconnected input, and cycles",
          body: `
            <p>A single traversal reaches only the component containing its start. Real inputs are often disconnected, so the correct pattern is a loop over all nodes: if a node is unvisited, start a new traversal and increment the component count. The total cost is still <code>O(V + E)</code>, because each node and edge is visited once across all starts. Skipping the outer loop is the most common BFS/DFS bug: the code is right, the answer is one component, and the input had five.</p>
            <p>For undirected cycle detection, DFS carries the parent. An edge to an already-visited neighbour that is not the parent closes a cycle. Parallel edges break the simple parent rule — two edges between the same pair look like a cycle unless the traversal tracks edge ids — so a graph that allows multi-edges needs that extra bookkeeping or deduplication at ingestion. A self-loop is a cycle of length one and is detected immediately.</p>
            <p>For directed graphs, the colour scheme is the reliable test. Grey means the node is on the current recursion stack, so an edge back to it closes a directed cycle. Black means the node is finished, so an edge to it is harmless. Union-find is an alternative for undirected graphs only; it cannot detect directed cycles because it ignores edge direction.</p>
            <p>The same traversal machinery answers connected components, bipartiteness (two-colour during BFS, reject an edge whose endpoints share a colour), and grid flood fill. The differences are in what is stored per node and what is checked on each edge, not in the traversal itself. Recognising the shared skeleton is most of the interview work.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>BFS and DFS are <code>O(V + E)</code> time: each node enters the frontier once and each edge is examined once from each endpoint. Space is <code>O(V)</code> for the visited set and the queue, stack or parent array; the queue can hold <code>O(V)</code> nodes in a star graph, and the recursion stack can reach <code>O(V)</code> on a path graph.</p>
            <p>The first failure is the JavaScript queue. <code>Array.prototype.shift()</code> is <code>O(n)</code> because it reindexes the array, so a BFS built on <code>shift()</code> is <code>O(V²)</code> despite the algorithm being linear. Use an index pointer over the array, or a deque implementation. The same trap exists in Python with <code>list.pop(0)</code>.</p>
            <p>The second is marking visited at dequeue instead of enqueue, which lets duplicates into the queue and can make the queue superlinear. The third is recursion depth: a path graph with 100,000 nodes overflows the JavaScript call stack long before the algorithm finishes. Convert to an explicit stack when the depth is data-dependent.</p>
            <p>The fourth is the disconnected input. The fifth is applying the undirected parent rule to a directed graph, or the colour rule to an undirected one; the two cycle tests are not interchangeable. The sixth is trusting a topological order without checking its length — a cyclic graph returns a partial order, and downstream code builds half the project before failing.</p>
          `,
        },
        {
          kind: "visual",
          title: "BFS explores in rings",
          frames: [
            {
              id: "f1",
              kind: "graph",
              caption:
                "BFS starts at node 0; its neighbours 1 and 2 are the first ring, at distance 1.",
              state: {
                kind: "graph",
                nodes: [
                  { id: "0", label: "0" },
                  { id: "1", label: "1" },
                  { id: "2", label: "2" },
                  { id: "3", label: "3" },
                  { id: "4", label: "4" },
                  { id: "5", label: "5" },
                ],
                edges: [
                  { from: "0", to: "1" },
                  { from: "0", to: "2" },
                  { from: "1", to: "3" },
                  { from: "1", to: "4" },
                  { from: "2", to: "4" },
                  { from: "3", to: "5" },
                  { from: "4", to: "5" },
                ],
                highlightNodes: ["0"],
              },
            },
            {
              id: "f2",
              kind: "graph",
              caption:
                "The first ring finishes; 3 and 4 are now at distance 2, discovered from 1.",
              state: {
                kind: "graph",
                nodes: [
                  { id: "0", label: "0" },
                  { id: "1", label: "1" },
                  { id: "2", label: "2" },
                  { id: "3", label: "3" },
                  { id: "4", label: "4" },
                  { id: "5", label: "5" },
                ],
                edges: [
                  { from: "0", to: "1" },
                  { from: "0", to: "2" },
                  { from: "1", to: "3" },
                  { from: "1", to: "4" },
                  { from: "2", to: "4" },
                  { from: "3", to: "5" },
                  { from: "4", to: "5" },
                ],
                highlightNodes: ["3", "4"],
              },
            },
            {
              id: "f3",
              kind: "graph",
              caption:
                "The last ring: 5 is at distance 3 from the source; BFS has now visited every node.",
              state: {
                kind: "graph",
                nodes: [
                  { id: "0", label: "0" },
                  { id: "1", label: "1" },
                  { id: "2", label: "2" },
                  { id: "3", label: "3" },
                  { id: "4", label: "4" },
                  { id: "5", label: "5" },
                ],
                edges: [
                  { from: "0", to: "1" },
                  { from: "0", to: "2" },
                  { from: "1", to: "3" },
                  { from: "1", to: "4" },
                  { from: "2", to: "4" },
                  { from: "3", to: "5" },
                  { from: "4", to: "5" },
                ],
                highlightNodes: ["5"],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "BFS distances and topological sort",
          language: "javascript",
          starter: `function bfsDistances(adj, start) {
  // TODO: queue with an index pointer; distances -1 for unreachable.
  return [];
}

function topologicalSort(n, edges) {
  // TODO: Kahn's algorithm; return [] if a cycle remains.
  return [];
}

console.log(bfsDistances([[1, 2], [3, 4], [4], [5], [5], []], 0));
console.log(topologicalSort(4, [[0, 1], [0, 2], [1, 3], [2, 3]]));`,
          solution: `function bfsDistances(adj, start) {
  const dist = new Array(adj.length).fill(-1);
  dist[start] = 0;
  const queue = [start];
  let head = 0;
  while (head < queue.length) {
    const u = queue[head++];
    for (const v of adj[u]) {
      if (dist[v] !== -1) continue;
      dist[v] = dist[u] + 1;
      queue.push(v);
    }
  }
  return dist;
}

function topologicalSort(n, edges) {
  const adj = Array.from({ length: n }, () => []);
  const indegree = new Array(n).fill(0);
  for (const [u, v] of edges) {
    adj[u].push(v);
    indegree[v]++;
  }
  const queue = [];
  for (let i = 0; i < n; i++) if (indegree[i] === 0) queue.push(i);
  const order = [];
  let head = 0;
  while (head < queue.length) {
    const u = queue[head++];
    order.push(u);
    for (const v of adj[u]) {
      indegree[v]--;
      if (indegree[v] === 0) queue.push(v);
    }
  }
  return order.length === n ? order : [];
}

console.log(bfsDistances([[1, 2], [3, 4], [4], [5], [5], []], 0)); // [0,1,1,2,2,3]
console.log(topologicalSort(4, [[0, 1], [0, 2], [1, 3], [2, 3]])); // [0,1,2,3]`,
          tests: [
            {
              input: "bfsDistances([[1,2],[3,4],[4],[5],[5],[]], 0)",
              expected: "[0,1,1,2,2,3]",
            },
            { input: "bfsDistances([[1],[0],[]], 0)", expected: "[0,1,-1]" },
            { input: "bfsDistances([[]], 0)", expected: "[0]" },
            { input: "bfsDistances([[1],[0]], 1)", expected: "[1,0]" },
            {
              input: "topologicalSort(4, [[0,1],[0,2],[1,3],[2,3]])",
              expected: "[0,1,2,3]",
            },
            { input: "topologicalSort(2, [[0,1],[1,0]])", expected: "[]" },
            { input: "topologicalSort(1, [])", expected: "[0]" },
            { input: "topologicalSort(3, [[2,0],[2,1]])", expected: "[2,0,1]" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why BFS marks a node visited when it is enqueued rather than when it is dequeued. Then explain why a directed graph needs three colours for cycle detection while an undirected graph needs only a parent pointer.",
        },
        {
          kind: "recap",
          points: [
            "BFS uses a queue, marks on enqueue, and its level order proves shortest unweighted distances.",
            "DFS uses recursion or a stack; preorder is discovery, finish order feeds topological sort.",
            "Kahn's algorithm detects cycles by comparing the order length with V.",
            "Disconnected graphs need a loop over all starts; both traversals are O(V + E).",
          ],
        },
      ],
      sources: [
        {
          label: "VisuAlgo — DFS/BFS",
          url: "https://visualgo.net/en/dfsbfs",
        },
        {
          label: "CP-Algorithms — Depth-First Search",
          url: "https://cp-algorithms.com/graph/depth-first-search.html",
        },
      ],
      attribution:
        "Synthesis of VisuAlgo's traversal visualisation and CP-Algorithms' DFS notes, with the queue and colouring arguments derived here.",
    },
    {
      slug: "shortest-paths",
      title: "Shortest paths",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A latency-aware router holds a directed graph of links, each with a measured delay in milliseconds. It must return the smallest total delay from the ingress node to every other node, and it must notice when a link's delay is negative — a measurement artefact that breaks the usual algorithm.</p>
            <p>Shortest paths are where the choice of algorithm is decided by three properties of the input: are the edges weighted, are any weights negative, and does the problem need one source or all pairs. BFS answers the unweighted case in linear time. Dijkstra answers non-negative weights with a priority queue. Bellman-Ford answers negative edges and detects negative cycles. Floyd-Warshall answers all pairs. Using the wrong one is not a performance issue; it is a correctness issue, and the negative-weight counterexample is small enough to memorise.</p>
          `,
        },
        {
          kind: "concept",
          title: "Dijkstra: settle the closest unsettled node",
          body: `
            <p>Dijkstra maintains a tentative distance for every node, initially infinity except the source at zero. Repeatedly select the unsettled node with the smallest tentative distance, mark it settled, and relax every outgoing edge: if <code>dist[u] + w(u, v) &lt; dist[v]</code>, update <code>dist[v]</code>. When all reachable nodes are settled, the distances are final.</p>
            <p>Trace the directed graph <code>0→1 (4)</code>, <code>0→2 (1)</code>, <code>2→1 (2)</code>, <code>1→3 (1)</code>, <code>2→3 (5)</code>, <code>3→4 (3)</code>. Start <code>dist = [0, ∞, ∞, ∞, ∞]</code>. Settle 0, relax: <code>d1 = 4</code>, <code>d2 = 1</code>. The smallest unsettled is 2 at 1; settle it, relax <code>1</code> to <code>1 + 2 = 3</code> (improving 4) and <code>3</code> to <code>1 + 5 = 6</code>. Settle 1 at 3; relax 3 to <code>3 + 1 = 4</code>. Settle 3 at 4; relax 4 to <code>4 + 3 = 7</code>. Settle 4. Final <code>[0, 3, 1, 4, 7]</code>.</p>
            <p>The invariant is that when a node is settled, its distance is the true shortest distance. Every path to that node must leave the settled set through some edge, and the cheapest such crossing is the node just settled. If a shorter path existed, it would have crossed earlier with a smaller distance, and the algorithm would have selected it first. The argument uses non-negativity: extending a path by an edge cannot make it cheaper, so no future path can undercut a settled node.</p>
            <p>With a binary heap the cost is <code>O((V + E) log V)</code>. The heap may contain stale entries — a node can be pushed several times as its distance improves — so the implementation checks <code>if (d &gt; dist[u]) continue;</code> on pop. With an array scan for the minimum the cost is <code>O(V² + E)</code>, which is better for dense graphs and simpler to write. The lesson's code uses the array form; the heap form is the production choice for sparse graphs.</p>
          `,
        },
        {
          kind: "concept",
          title: "Why negative weights break Dijkstra",
          body: `
            <p>Take <code>A→B (2)</code>, <code>A→C (5)</code>, <code>C→B (-4)</code>. Dijkstra settles A at 0, relaxes B to 2 and C to 5. It settles B next at 2. Then it settles C at 5 and relaxes C→B to <code>5 - 4 = 1</code>, but B is already settled and is never reconsidered. The algorithm returns 2 for A→B; the true shortest path is A→C→B with cost 1.</p>
            <p>The failure is not an implementation detail — it is the invariant. The proof that a settled node is final assumes every extension adds non-negative weight, so a later path cannot be cheaper. A negative edge violates that assumption: a path that looks expensive now can become cheap after one more hop. No amount of heap tuning repairs it.</p>
            <p>Bellman-Ford handles negative edges by relaxing every edge <code>V - 1</code> times. A shortest path that does not repeat a node has at most <code>V - 1</code> edges, and each round guarantees that all shortest paths using at most <code>k</code> edges are correct after round <code>k</code>. After <code>V - 1</code> rounds every shortest simple path is found. A <code>V</code>-th round that still improves a distance proves a negative cycle reachable from the source, because only a cycle can keep decreasing a path indefinitely.</p>
            <p>Trace <code>0→1 (4)</code>, <code>0→2 (5)</code>, <code>1→2 (-3)</code> with <code>V = 3</code>. Round one: <code>d1 = 4</code>, <code>d2 = 5</code>, then <code>1→2</code> gives <code>1</code>. Round two: no change; two rounds suffice, as <code>V - 1 = 2</code>. Add <code>2→1 (-2)</code> and the third round improves again — the negative cycle 1→2→1 is detected. The cost is <code>O(V·E)</code>, which is why the algorithm is reserved for graphs that actually need it.</p>
          `,
        },
        {
          kind: "concept",
          title: "All pairs and the rest of the toolbox",
          body: `
            <p>Floyd-Warshall computes shortest paths between every pair in <code>O(V³)</code>. Initialise a matrix with edge weights, zero on the diagonal and infinity elsewhere. For each intermediate node <code>k</code>, for each pair <code>(i, j)</code>, set <code>dist[i][j] = min(dist[i][j], dist[i][k] + dist[k][j])</code>. The loop order matters: <code>k</code> must be the outermost loop, because after iteration <code>k</code> the table encodes paths that use only nodes <code>0..k</code> as intermediates.</p>
            <p>For a DAG, shortest paths are linear. Process nodes in topological order and relax outgoing edges once; every path is considered in the only order in which it can be built. The cost is <code>O(V + E)</code>, better than Dijkstra and without a heap. This is why dependency graphs and version-resolution graphs are often easier than general weighted graphs: the acyclicity is free structure.</p>
            <p>For weights that are only 0 or 1, a deque replaces the heap. Push a 0-weight relaxation to the front and a 1-weight relaxation to the back; the deque stays sorted by distance and the algorithm is <code>O(V + E)</code>. This is a useful special case, not a general replacement for Dijkstra.</p>
            <p>The choice table is short. Unweighted: BFS. Non-negative weights: Dijkstra. Negative edges: Bellman-Ford. Negative cycle: Bellman-Ford's extra round. All pairs, small <code>V</code>: Floyd-Warshall. DAG: topological relaxation. 0/1 weights: deque BFS. State the input properties before naming the algorithm, and the choice follows.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>BFS: <code>O(V + E)</code>. Dijkstra with a binary heap: <code>O((V + E) log V)</code>; with an array scan: <code>O(V² + E)</code>. Bellman-Ford: <code>O(V·E)</code>. Floyd-Warshall: <code>O(V³)</code> time and <code>O(V²)</code> space. DAG relaxation: <code>O(V + E)</code> after the topological sort.</p>
            <p>The first failure is Dijkstra with a negative edge. The second is early exit: stopping when the target is settled is safe with non-negative weights and wrong with negative ones. The third is stale heap entries — popping a node whose recorded distance is worse than the current best and relaxing from it anyway, which can only cost time, not correctness, if the check is present, and can produce wrong answers if the code overwrites distances without checking.</p>
            <p>The fourth is <code>Infinity</code> arithmetic. In JavaScript, <code>Infinity + w</code> is still <code>Infinity</code>, so an unreachable node never relaxes; that part is safe. But returning <code>Infinity</code> to a caller that serialises with <code>JSON.stringify</code> yields <code>null</code>, and comparing distances with <code>&lt;</code> against a sentinel of <code>-1</code> gives wrong results. Normalise unreachable nodes at the boundary.</p>
            <p>The fifth is directed versus undirected input. Adding only one direction to an undirected graph makes half the paths invisible; adding both directions where the input was directed creates paths that do not exist. The sixth is weight type: fractional weights are fine, but negative zero and <code>NaN</code> propagate silently. Validate the input before the first relaxation, not after the answer looks strange.</p>
          `,
        },
        {
          kind: "visual",
          title: "Dijkstra settles the closest node",
          frames: [
            {
              id: "f1",
              kind: "graph",
              caption:
                "dist = [0, ∞, ∞, ∞, ∞]; settle 0 and relax its outgoing edges: d1 = 4, d2 = 1.",
              state: {
                kind: "graph",
                nodes: [
                  { id: "0", label: "0" },
                  { id: "1", label: "1" },
                  { id: "2", label: "2" },
                  { id: "3", label: "3" },
                  { id: "4", label: "4" },
                ],
                edges: [
                  { from: "0", to: "1", weight: 4, directed: true },
                  { from: "0", to: "2", weight: 1, directed: true },
                  { from: "2", to: "1", weight: 2, directed: true },
                  { from: "1", to: "3", weight: 1, directed: true },
                  { from: "2", to: "3", weight: 5, directed: true },
                  { from: "3", to: "4", weight: 3, directed: true },
                ],
                highlightNodes: ["0"],
                highlightEdges: ["0->1", "0->2"],
              },
            },
            {
              id: "f2",
              kind: "graph",
              caption:
                "The smallest unsettled is 2 at distance 1; settle it and relax: 1 improves to 3, 3 to 6.",
              state: {
                kind: "graph",
                nodes: [
                  { id: "0", label: "0" },
                  { id: "1", label: "1" },
                  { id: "2", label: "2" },
                  { id: "3", label: "3" },
                  { id: "4", label: "4" },
                ],
                edges: [
                  { from: "0", to: "1", weight: 4, directed: true },
                  { from: "0", to: "2", weight: 1, directed: true },
                  { from: "2", to: "1", weight: 2, directed: true },
                  { from: "1", to: "3", weight: 1, directed: true },
                  { from: "2", to: "3", weight: 5, directed: true },
                  { from: "3", to: "4", weight: 3, directed: true },
                ],
                highlightNodes: ["2"],
                highlightEdges: ["2->1", "2->3"],
              },
            },
            {
              id: "f3",
              kind: "graph",
              caption:
                "Settle 3 at distance 4 and relax 4 to 7; final distances [0, 3, 1, 4, 7].",
              state: {
                kind: "graph",
                nodes: [
                  { id: "0", label: "0" },
                  { id: "1", label: "1" },
                  { id: "2", label: "2" },
                  { id: "3", label: "3" },
                  { id: "4", label: "4" },
                ],
                edges: [
                  { from: "0", to: "1", weight: 4, directed: true },
                  { from: "0", to: "2", weight: 1, directed: true },
                  { from: "2", to: "1", weight: 2, directed: true },
                  { from: "1", to: "3", weight: 1, directed: true },
                  { from: "2", to: "3", weight: 5, directed: true },
                  { from: "3", to: "4", weight: 3, directed: true },
                ],
                highlightNodes: ["3"],
                highlightEdges: ["3->4"],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Dijkstra with an array scan",
          language: "javascript",
          starter: `function dijkstra(n, edges, src) {
  // TODO: adjacency list, settle the nearest unsettled node, relax.
  // Return -1 for unreachable nodes.
  return [];
}

console.log(dijkstra(5, [[0, 1, 4], [0, 2, 1], [2, 1, 2], [1, 3, 1], [2, 3, 5], [3, 4, 3]], 0));`,
          solution: `function dijkstra(n, edges, src) {
  const adj = Array.from({ length: n }, () => []);
  for (const [u, v, w] of edges) adj[u].push([v, w]);
  const dist = new Array(n).fill(Infinity);
  const settled = new Array(n).fill(false);
  dist[src] = 0;
  for (let step = 0; step < n; step++) {
    let u = -1;
    for (let i = 0; i < n; i++) {
      if (settled[i] || dist[i] === Infinity) continue;
      if (u === -1 || dist[i] < dist[u]) u = i;
    }
    if (u === -1) break;
    settled[u] = true;
    for (const [v, w] of adj[u]) {
      const candidate = dist[u] + w;
      if (candidate < dist[v]) dist[v] = candidate;
    }
  }
  return dist.map((d) => (d === Infinity ? -1 : d));
}

console.log(dijkstra(5, [[0, 1, 4], [0, 2, 1], [2, 1, 2], [1, 3, 1], [2, 3, 5], [3, 4, 3]], 0)); // [0,3,1,4,7]`,
          tests: [
            {
              input:
                "dijkstra(5, [[0,1,4],[0,2,1],[2,1,2],[1,3,1],[2,3,5],[3,4,3]], 0)",
              expected: "[0,3,1,4,7]",
            },
            { input: "dijkstra(2, [[0,1,5]], 0)", expected: "[0,5]" },
            { input: "dijkstra(3, [[0,1,2]], 0)", expected: "[0,2,-1]" },
            { input: "dijkstra(1, [], 0)", expected: "[0]" },
            { input: "dijkstra(2, [[0,1,5],[0,1,2]], 0)", expected: "[0,2]" },
            { input: "dijkstra(3, [[1,2,7]], 0)", expected: "[0,-1,-1]" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Reproduce the negative-edge counterexample from memory and state exactly which invariant it violates. Then explain why Kahn's order makes DAG shortest paths linear.",
        },
        {
          kind: "recap",
          points: [
            "BFS for unweighted, Dijkstra for non-negative, Bellman-Ford for negative edges, Floyd-Warshall for all pairs.",
            "Dijkstra settles the nearest unsettled node; non-negativity is what makes the settlement final.",
            "Bellman-Ford relaxes V − 1 times and detects negative cycles on the V-th.",
            "Floyd-Warshall puts the intermediate node in the outermost loop.",
          ],
        },
      ],
      sources: [
        {
          label: "VisuAlgo — Single-Source Shortest Paths",
          url: "https://visualgo.net/en/sssp",
        },
        {
          label: "CP-Algorithms — Dijkstra",
          url: "https://cp-algorithms.com/graph/dijkstra.html",
        },
      ],
      attribution:
        "Synthesis of VisuAlgo's SSSP visualisation and CP-Algorithms' Dijkstra notes, with the settlement proof and negative-edge counterexample derived here.",
    },
    {
      slug: "mst-and-union-find",
      title: "MST & union-find",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A campus network must connect every building with fibre. Each possible trench between two buildings has a cost, and the network needs every building connected with the minimum total trench length. A second feature groups students into project teams and must answer, after a stream of pairings, whether two students are already in the same team.</p>
            <p>The first problem is a minimum spanning tree; the second is disjoint-set union. They meet in Kruskal's algorithm, which sorts the trenches by cost and adds each one only if its endpoints are not already connected. The data structure that answers "already connected" in near-constant time is union-find, and its two optimisations — path compression and union by rank — are what make Kruskal competitive with Prim on sparse graphs.</p>
          `,
        },
        {
          kind: "concept",
          title: "MST and the cut property",
          body: `
            <p>A spanning tree of a connected undirected graph is a subset of <code>V - 1</code> edges that connects every node without a cycle. A minimum spanning tree minimises the sum of edge weights. The cut property is the reason greedy works: for any partition of the nodes into two non-empty sets, the minimum-weight edge crossing the cut belongs to some MST.</p>
            <p>The proof is an exchange. Let <code>e</code> be the cheapest crossing edge and <code>T</code> an MST that does not contain it. Adding <code>e</code> to <code>T</code> creates exactly one cycle, and that cycle must contain another edge <code>f</code> crossing the same cut. Replacing <code>f</code> with <code>e</code> keeps the tree spanning and cannot increase its weight, because <code>e</code> is the cheapest crossing edge. So some MST contains <code>e</code>. This is the same exchange pattern as interval scheduling, with cuts instead of intervals.</p>
            <p>Prim's algorithm grows one tree from a start node. At each step it adds the cheapest edge with exactly one endpoint in the tree. That edge is the minimum crossing edge for the cut between the tree and the rest, so the cut property guarantees it is safe. Trace edges <code>0-1 (1)</code>, <code>1-2 (2)</code>, <code>0-2 (3)</code>, <code>2-3 (4)</code>, <code>1-3 (5)</code>. From 0, the cheapest crossing edge is 0-1 (1). From <code>{0, 1}</code>, the candidates are 1-2 (2), 0-2 (3) and 1-3 (5); take 1-2. From <code>{0, 1, 2}</code>, take 2-3 (4). Total 7. The 0-2 edge is skipped because both endpoints are already inside, and 1-3 is skipped because 2-3 is cheaper.</p>
            <p>With a binary heap of crossing edges, Prim is <code>O(E log V)</code> for an adjacency list. With an array of best-known connection costs it is <code>O(V²)</code>, which is better for dense graphs. Prim is naturally sequential and easy to grow from a start node; Kruskal is easier to reason about when the input is already an edge list.</p>
          `,
        },
        {
          kind: "concept",
          title: "Kruskal: sort edges, union components",
          body: `
            <p>Kruskal sorts every edge by weight and scans the list. For each edge, ask whether its endpoints are already in the same component. If they are not, add the edge to the tree and merge the components. If they are, adding the edge would close a cycle, so skip it. Stop after <code>V - 1</code> edges; if the scan ends earlier, the graph is disconnected.</p>
            <p>On the same graph, the sorted order is 1 (0-1), 2 (1-2), 3 (0-2), 4 (2-3), 5 (1-3). Take 0-1 and 1-2, merging <code>{0, 1}</code> with <code>{2}</code>. Edge 0-2 now joins two nodes in the same component, so it is skipped. Take 2-3. Edge 1-3 is also internal and skipped. Three edges, total 7. The skip decisions are exactly the cycle checks, and they are why Kruskal needs a connectivity structure rather than a visited array.</p>
            <p>The cut property justifies each accepted edge differently from Prim. Consider the cut formed by the component containing one endpoint at the moment the edge is considered. Any cheaper edge crossing that cut would have been processed earlier. At that earlier moment its endpoints were in different components — the current component only grows, and the other endpoint is outside it — so the cheaper edge would have been accepted, merging the two sides. Since they are still separate, no cheaper crossing edge exists, and the accepted edge is a minimum crossing edge. The proof is less direct than Prim's but the implementation is shorter: sort plus union-find.</p>
            <p>Equal weights mean multiple MSTs. Kruskal's tie order depends on the sort, and any tie order produces an MST with the same total weight; the set of edges may differ. Tests should assert the total weight or the count, not a specific edge set, unless the tie-break is part of the contract.</p>
          `,
        },
        {
          kind: "concept",
          title: "Union-find: two arrays and two optimisations",
          body: `
            <p>Union-find stores a parent pointer per node. <code>find(x)</code> follows parents to the root, which represents the component. <code>union(x, y)</code> finds both roots; if they differ, it links one root under the other. The naive version can build a chain of length <code>n</code>, making <code>find</code> linear and a sequence of unions quadratic.</p>
            <p>Path compression flattens the chain during <code>find</code>: every node on the path is re-pointed directly at the root. Union by rank keeps the tree shallow by attaching the shorter tree under the taller one, using a rank or size array. With both, the amortised cost per operation is <code>O(α(n))</code>, where <code>α</code> is the inverse Ackermann function — at most four for any input that fits in the universe. With only one optimisation the bound is <code>O(log n)</code>; with neither it is <code>O(n)</code>.</p>
            <p>Trace five nodes. <code>union(0, 1)</code>: equal ranks, so parent<code>[1] = 0</code> and rank<code>[0] = 1</code>. <code>union(2, 3)</code>: parent<code>[3] = 2</code>, rank<code>[2] = 1</code>. <code>union(1, 3)</code>: find(1) is 0, find(3) is 2, both rank 1, so parent<code>[2] = 0</code> and rank<code>[0] = 2</code>. Now <code>find(3)</code> walks 3 → 2 → 0 and compresses 3's parent to 0. A later <code>find(3)</code> is one step.</p>
            <p>The root is the component id. Two nodes are connected exactly when their roots are equal. The number of components starts at <code>n</code> and decreases by one per successful union, which is a useful counter for connectivity problems and for Kruskal's early exit. Union returns a boolean — false when the nodes were already connected — and that boolean is the cycle check.</p>
          `,
        },
        {
          kind: "concept",
          title: "Where MST logic stops",
          body: `
            <p>Directed graphs do not have a minimum spanning tree in the undirected sense. The analogue is a minimum arborescence: a directed tree rooted at a given node with a path to every other node. It is solved by Chu-Liu/Edmonds, not by Prim or Kruskal, and the difference is real — a directed edge can only be traversed one way, so a cheapest-edge cut argument needs a root and an orientation.</p>
            <p>A disconnected undirected graph has no spanning tree. The correct output is a minimum spanning forest, one tree per component, and Kruskal naturally produces it by stopping when the edge list is exhausted. The code must distinguish "forest" from "failure": returning -1 for a disconnected graph is a contract choice, and the caller must know which one it is getting.</p>
            <p>Negative edge weights are fine for MST. The cut property compares edges within a cut and does not care about the sign of the total; a negative edge is simply attractive. This is the opposite of Dijkstra, where negative edges break the settlement proof. Do not carry the shortest-path intuition into the MST problem.</p>
            <p>A maximum spanning tree is the same algorithm with the comparator reversed, or every weight negated. The cut property holds for the maximum because the exchange argument only needs "cheapest crossing edge" to be replaced by "most expensive crossing edge". The structure is identical; the direction of the inequality is the only change.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Prim with a binary heap: <code>O(E log V)</code> time, <code>O(V + E)</code> space. Prim with an array scan: <code>O(V²)</code>. Kruskal: <code>O(E log E)</code> for the sort plus near-linear union-find, <code>O(V + E)</code> space. Union-find with path compression and union by rank: <code>O(α(n))</code> amortised per operation, <code>O(n)</code> space for the parent and rank arrays.</p>
            <p>The first failure is a union-find without path compression, which is correct but can degrade to a linked list. The second is union by rank that reads a stale rank after a path compression changed the tree — ranks are only meaningful at roots, so find both roots before comparing. The third is forgetting that <code>union</code> must return false for an already-connected pair; Kruskal's cycle check depends on it.</p>
            <p>The fourth is sorting with the default comparator. JavaScript's default sort converts numbers to strings, so <code>10</code> sorts before <code>2</code>; an edge-weight sort without <code>(a, b) =&gt; a - b</code> silently produces a non-minimal tree. The fifth is stopping at <code>V</code> edges instead of <code>V - 1</code>, or not checking the count at all, which turns a cycle into an accepted edge and inflates the total.</p>
            <p>The sixth is indexing. Kruskal receives edges as node ids; if the ids are one-based and the parent array is zero-based, the last node indexes out of bounds and the union silently does nothing. The seventh is assuming the MST is unique. It is not when weights tie, and a test that compares edge lists rather than totals will fail on a valid alternative.</p>
          `,
        },
        {
          kind: "visual",
          title: "Kruskal adds the cheapest safe edge",
          frames: [
            {
              id: "f1",
              kind: "graph",
              caption:
                "Sorted by weight, take 0-1 (1) and 1-2 (2); components merge. Edge 0-2 now closes a cycle and is skipped.",
              state: {
                kind: "graph",
                nodes: [
                  { id: "0", label: "0" },
                  { id: "1", label: "1" },
                  { id: "2", label: "2" },
                  { id: "3", label: "3" },
                ],
                edges: [
                  { from: "0", to: "1", weight: 1 },
                  { from: "1", to: "2", weight: 2 },
                  { from: "0", to: "2", weight: 3 },
                  { from: "2", to: "3", weight: 4 },
                  { from: "1", to: "3", weight: 5 },
                ],
                highlightEdges: ["0->1", "1->2"],
              },
            },
            {
              id: "f2",
              kind: "graph",
              caption:
                "Take 2-3 (4); edges 0-2 and 1-3 now close cycles and are skipped. The tree total is 7.",
              state: {
                kind: "graph",
                nodes: [
                  { id: "0", label: "0" },
                  { id: "1", label: "1" },
                  { id: "2", label: "2" },
                  { id: "3", label: "3" },
                ],
                edges: [
                  { from: "0", to: "1", weight: 1 },
                  { from: "1", to: "2", weight: 2 },
                  { from: "0", to: "2", weight: 3 },
                  { from: "2", to: "3", weight: 4 },
                  { from: "1", to: "3", weight: 5 },
                ],
                highlightEdges: ["0->1", "1->2", "2->3"],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Union-find and Kruskal",
          language: "javascript",
          starter: `class DSU {
  constructor(n) {
    this.parent = Array.from({ length: n }, (_, i) => i);
    this.rank = new Array(n).fill(0);
  }
  find(x) {
    // TODO: path compression.
    return x;
  }
  union(a, b) {
    // TODO: union by rank; return false if already connected.
    return true;
  }
}

function kruskal(n, edges) {
  // TODO: sort by weight, union, stop at n - 1; return -1 if disconnected.
  return -1;
}

console.log(kruskal(4, [[0, 1, 1], [1, 2, 2], [0, 2, 3], [2, 3, 4], [1, 3, 5]]));`,
          solution: `class DSU {
  constructor(n) {
    this.parent = Array.from({ length: n }, (_, i) => i);
    this.rank = new Array(n).fill(0);
  }
  find(x) {
    if (this.parent[x] !== x) {
      this.parent[x] = this.find(this.parent[x]);
    }
    return this.parent[x];
  }
  union(a, b) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return false;
    if (this.rank[ra] < this.rank[rb]) {
      this.parent[ra] = rb;
    } else if (this.rank[ra] > this.rank[rb]) {
      this.parent[rb] = ra;
    } else {
      this.parent[rb] = ra;
      this.rank[ra]++;
    }
    return true;
  }
}

function kruskal(n, edges) {
  const dsu = new DSU(n);
  const sorted = [...edges].sort((a, b) => a[2] - b[2]);
  let total = 0;
  let used = 0;
  for (const [u, v, w] of sorted) {
    if (!dsu.union(u, v)) continue;
    total += w;
    used++;
    if (used === n - 1) break;
  }
  return used === n - 1 ? total : -1;
}

console.log(kruskal(4, [[0, 1, 1], [1, 2, 2], [0, 2, 3], [2, 3, 4], [1, 3, 5]])); // 7`,
          tests: [
            {
              input: "kruskal(4, [[0,1,1],[1,2,2],[0,2,3],[2,3,4],[1,3,5]])",
              expected: "7",
            },
            { input: "kruskal(2, [])", expected: "-1" },
            { input: "kruskal(1, [])", expected: "0" },
            {
              input: "kruskal(3, [[0,1,5],[1,2,5],[0,2,10]])",
              expected: "10",
            },
            { input: "kruskal(3, [[0,1,1],[1,2,1],[0,2,1]])", expected: "2" },
            {
              input:
                "const d = new DSU(3); d.union(0, 1); d.find(0) === d.find(2)",
              expected: "false",
            },
            {
              input:
                "const d = new DSU(4); d.union(0, 1); d.union(1, 2); d.find(2) === d.find(0)",
              expected: "true",
            },
            {
              input: "const d = new DSU(2); d.union(0, 1); d.union(1, 0)",
              expected: "false",
            },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "State the cut property and use it to explain why Prim's cheapest crossing edge is safe. Then explain why union by rank and path compression each help, and what goes wrong if only one is used.",
        },
        {
          kind: "recap",
          points: [
            "The cut property makes the cheapest crossing edge safe; Prim repeatedly takes it.",
            "Kruskal sorts edges and unions components, skipping edges that would close a cycle.",
            "Union-find with path compression and union by rank is O(α(n)) amortised.",
            "MSTs are defined for undirected graphs; directed graphs need an arborescence algorithm.",
          ],
        },
      ],
      sources: [
        {
          label: "VisuAlgo — Minimum Spanning Tree",
          url: "https://visualgo.net/en/mst",
        },
        {
          label: "CP-Algorithms — Kruskal",
          url: "https://cp-algorithms.com/graph/mst_kruskal.html",
        },
        {
          label: "CP-Algorithms — Disjoint Set Union",
          url: "https://cp-algorithms.com/data_structures/disjoint_set_union.html",
        },
      ],
      attribution:
        "Synthesis of VisuAlgo's MST visualisation and CP-Algorithms' Kruskal and DSU notes, with the cut-property proof and complexity accounting derived here.",
    },
  ],
  interviewByte: {
    shape: "Find the shortest path in an unweighted graph.",
    strongAnswer:
      "BFS from the source; O(V+E) time and space. For weighted, use Dijkstra with a heap when weights are non-negative.",
    trap: "Using DFS for shortest path, Dijkstra with negative edges, or a matrix for a sparse graph.",
  },
  recap: [
    "Graphs: list for sparse, matrix for dense, edge list for batch algorithms.",
    "BFS for unweighted shortest path; Dijkstra for non-negative; Bellman-Ford for negative edges.",
    "Topological sort needs a cycle check; union-find answers connectivity in near-constant time.",
    "MST via Prim or Kruskal; directed graphs need an arborescence algorithm instead.",
  ],
  attribution:
    "Synthesis of VisuAlgo, Princeton and CP-Algorithms graph material, with proofs derived here.",
};
