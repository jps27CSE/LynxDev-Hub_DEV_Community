import type { DsaModule } from "../types";

export const greedyModule: DsaModule = {
  slug: "greedy",
  order: 14,
  part: 2,
  partTitle: "Patterns",
  title: "Greedy Algorithms",
  description: "Interval scheduling, jump game, fractional knapsack, Huffman.",
  kind: "lesson",
  story:
    "Greedy: make the locally optimal choice and hope it is globally optimal. The art is proving (or finding a counterexample to) that hope.",
  chapters: [
    {
      slug: "greedy-basics",
      title: "Greedy basics",
      lessonSlug: "greedy-basics",
    },
    {
      slug: "interval",
      title: "Interval scheduling",
      lessonSlug: "interval-scheduling",
    },
    { slug: "classic", title: "Classic greedy", lessonSlug: "classic-greedy" },
  ],
  lessons: [
    {
      slug: "greedy-basics",
      title: "Greedy basics",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A release train moves through a sequence of stations. At station <code>i</code> the train can switch to any station up to <code>i + range[i]</code>. The operations team needs two answers: can the train reach the final station, and what is the fewest switches it can make? Both are solved by scanning once and tracking how far the train could possibly get — no lookahead, no backtracking.</p>
            <p>The same service also packs parcels into a delivery van. That second problem looks greedy too: sort by value per kilogram and load the best ratio first. For divisible cargo that rule is optimal. For indivisible parcels it is wrong, and the difference between those two cases is the entire subject of this lesson. Greedy is not a technique you apply; it is a claim you prove or refute.</p>
          `,
        },
        {
          kind: "concept",
          title: "The greedy loop and the reach invariant",
          body: `
            <p>For the jump problem, keep one number: <code>reach</code>, the farthest index reachable using the stations seen so far. At index <code>i</code>, first check whether <code>i &gt; reach</code>. If it is, no earlier station can land here, so the final station is unreachable and the answer is false. Otherwise update <code>reach = max(reach, i + range[i])</code> and continue.</p>
            <p>Trace <code>[2, 3, 1, 1, 4]</code>. Start <code>reach = 0</code>. At 0, range 2 → <code>reach = 2</code>. At 1 (≤ 2), range 3 → <code>reach = 4</code>. At 2, 3, 4 the reach stays 4, and the last index is 4, so the answer is true. Trace <code>[3, 2, 1, 0, 4]</code>: at 0 reach 3; at 1 reach 3; at 2 reach 3; at 3 reach 3; at 4, <code>4 &gt; 3</code>, so false. The zero at index 3 is a wall, and the scan stops at exactly the index it cannot cross.</p>
            <p>The invariant is that after processing index <code>i</code>, <code>reach</code> is the maximum index reachable from any station at or before <code>i</code>. The check <code>i &gt; reach</code> is the invariant's contrapositive: if the current index is beyond every reachable station, no path exists. The loop is <code>O(n)</code> because each index is visited once, and <code>O(1)</code> space because the entire state is one integer.</p>
            <p>The fewest-switches variant needs one more idea: expand the frontier level by level, like BFS. Track the end of the current jump range and the farthest station reachable from anywhere in it. When the scan reaches the current end, one more jump is unavoidable, so increment the count and move the end to the farthest reach. Trace <code>[2, 3, 1, 1, 4]</code>: from 0 the range ends at 2; while scanning 0 and 1 the farthest is 4; at index 2 the first level is exhausted, the count becomes 2, and the end moves to 4; the last index is inside, so the answer is 2. The scan never looks back, and the count is the number of range expansions.</p>
          `,
        },
        {
          kind: "concept",
          title: "Two proofs: exchange and staying ahead",
          body: `
            <p>An <em>exchange argument</em> takes an optimal solution that disagrees with the greedy choice and swaps the disagreement for the greedy choice without making the solution worse. Since the result is still optimal, some optimal solution contains the greedy choice; applying the argument repeatedly shows the greedy solution is optimal.</p>
            <p>Concretely, suppose a knapsack is filled by density and an optimal solution takes a lower-density item while a higher-density item is not fully loaded. Swap one unit of the lower-density item for one unit of the higher-density one. Capacity is unchanged and value rises, contradicting optimality. So no optimal solution can leave a higher-density item behind while carrying a lower-density one — which is exactly what the density sort does. This argument is why fractional knapsack is greedy-safe and 0/1 knapsack is not: with indivisible items there is no unit to swap.</p>
            <p>A <em>staying-ahead</em> argument compares the greedy partial solution with an arbitrary strategy after every step. For the jump problem, claim that after scanning <code>i</code> stations the greedy <code>reach</code> is at least the reach of any strategy that has also processed <code>i</code> stations. The base case is index 0. The inductive step is the <code>max</code>: any strategy's reach after <code>i</code> is either its previous reach or <code>i + range[i]</code>, and the greedy reach dominates both by the induction hypothesis and by taking the same maximum. If greedy cannot cross a gap, no strategy can, because every strategy's reach at that point is no larger.</p>
            <p>Both proofs are accepted in interviews, and the choice is practical. Exchange is natural when the solution is a set of choices and you can swap one for another. Staying ahead is natural when the algorithm computes a running bound and the question is whether any other algorithm could be further along. What is not acceptable is "it works on the examples" — that is a test, not a proof.</p>
          `,
        },
        {
          kind: "concept",
          title: "Where greedy fails: two counterexamples",
          body: `
            <p>0/1 knapsack: capacity 10, items <code>A = (weight 6, value 12)</code>, <code>B = (5, 9)</code>, <code>C = (5, 9)</code>. Densities are 2, 1.8 and 1.8. Density-greedy takes A, has 4 units left, cannot fit B or C, and returns 12. The optimal packing is B + C for 18. Greedy lost because taking the best single item consumed the capacity that two slightly worse items could have used together.</p>
            <p>Coin change: coins <code>[1, 3, 4]</code>, target 6. Largest-first greedy takes 4, then 1, then 1 — three coins. The optimum is 3 + 3 — two coins. The greedy choice is locally irreproachable and globally wrong because the coin system is not canonical. With coins <code>[1, 5, 10, 25]</code> the same rule is optimal, which is why the failure surprises people: the algorithm did not change, the instance did.</p>
            <p>These examples establish the method. To use greedy you must either prove the greedy-choice property for the specific problem or exhibit a counterexample and switch to dynamic programming or search. A failed attempt is information: 0/1 knapsack's counterexample is exactly why the knapsack lesson needs a two-dimensional DP table, and coin change's is why the DP recurrence takes a minimum over every coin.</p>
            <p>One more trap: a greedy algorithm with backtracking is just a search. If the code pushes a choice, discovers a dead end and undoes it, the correctness argument is no longer the greedy-choice property — it is exhaustive search with pruning, and its worst-case cost is exponential. The label matters because it predicts the proof and the complexity.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Jump game is <code>O(n)</code> time and <code>O(1)</code> space. The fewest-switches variant is also <code>O(n)</code> and <code>O(1)</code>: the level expansion is a second pointer, not a queue. Sort-based greedy — scheduling, fractional knapsack, Huffman — is dominated by the sort at <code>O(n log n)</code>, with a linear scan afterward.</p>
            <p>The first failure is skipping the proof. Code that passes the sample cases and fails on a hidden counterexample is the normal outcome of unproven greedy, not an unlucky one. The second is tie-breaking. When two items have equal density, either order gives the same optimal value for fractional knapsack, but a schedule with equal finish times can produce different (both optimal) sets; a test that asserts one specific set will flake.</p>
            <p>The third is confusing the problem with its relaxation. Fractional cargo can be split, so density ordering is optimal; parcels cannot, so it is not. The fourth is numeric: ratios are floating-point, and comparing <code>a.value / a.weight</code> with <code>b.value / b.weight</code> can misorder items that are mathematically equal. Cross-multiply (<code>a.value * b.weight</code> versus <code>b.value * a.weight</code>) when exactness matters, and guard zero-weight items before dividing.</p>
            <p>The fifth is state. The jump scan is correct only because <code>reach</code> is monotone; if the code recomputed the reachable set from scratch at every index it would be <code>O(n²)</code> and no longer greedy. A greedy algorithm's cost usually comes from never revisiting a decision — which is also why a single wrong decision is unrecoverable.</p>
          `,
        },
        {
          kind: "visual",
          title: "The reach scan",
          frames: [
            {
              id: "f1",
              kind: "array",
              caption:
                "One integer, reach = 0; at index 0 the range is 2, so reach becomes 2.",
              state: { kind: "array", values: [2, 3, 1, 1, 4], highlight: [0] },
            },
            {
              id: "f2",
              kind: "array",
              caption:
                "At index 1, within reach, the range is 3, so reach becomes max(2, 4) = 4; the scan skips ahead.",
              state: { kind: "array", values: [2, 3, 1, 1, 4], highlight: [1] },
            },
            {
              id: "f3",
              kind: "array",
              caption:
                "At index 4, 4 <= reach 4 — the final station is reachable. Answer: true.",
              state: { kind: "array", values: [2, 3, 1, 1, 4], highlight: [4] },
            },
          ],
        },
        {
          kind: "code",
          title: "Jump game and fewest jumps",
          language: "javascript",
          starter: `function canJump(nums) {
  // TODO: track the farthest reachable index; fail when i > reach.
  return false;
}

function jumpGameII(nums) {
  // TODO: expand the frontier level by level.
  return 0;
}

console.log(canJump([2, 3, 1, 1, 4]));
console.log(jumpGameII([2, 3, 1, 1, 4]));`,
          solution: `function canJump(nums) {
  let reach = 0;
  for (let i = 0; i < nums.length; i++) {
    if (i > reach) return false;
    reach = Math.max(reach, i + nums[i]);
  }
  return true;
}

function jumpGameII(nums) {
  let jumps = 0;
  let end = 0;
  let farthest = 0;
  for (let i = 0; i < nums.length - 1; i++) {
    farthest = Math.max(farthest, i + nums[i]);
    if (i === end) {
      jumps++;
      end = farthest;
    }
  }
  return jumps;
}

console.log(canJump([2, 3, 1, 1, 4])); // true
console.log(jumpGameII([2, 3, 1, 1, 4])); // 2`,
          tests: [
            { input: "canJump([2,3,1,1,4])", expected: "true" },
            { input: "canJump([3,2,1,0,4])", expected: "false" },
            { input: "canJump([0])", expected: "true" },
            { input: "canJump([0,1])", expected: "false" },
            { input: "canJump([2,0,0])", expected: "true" },
            { input: "canJump([1,0,1,0])", expected: "false" },
            { input: "jumpGameII([2,3,1,1,4])", expected: "2" },
            { input: "jumpGameII([2,3,0,1,4])", expected: "2" },
            { input: "jumpGameII([0])", expected: "0" },
            { input: "jumpGameII([2,1])", expected: "1" },
            { input: "jumpGameII([1,2,3])", expected: "2" },
            { input: "jumpGameII([1,1,1,1])", expected: "3" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "State the reach invariant for `canJump` and use it to prove the algorithm never rejects a reachable input. Then explain in one sentence why the 0/1 knapsack counterexample does not apply to fractional knapsack.",
        },
        {
          kind: "recap",
          points: [
            "Greedy is a claim: locally optimal choices must be proved to compose into a global optimum.",
            "Exchange swaps the greedy choice into an optimal solution; staying ahead dominates every alternative's partial state.",
            "Jump game tracks a monotone reach; one scan, O(n) time, O(1) space.",
            "0/1 knapsack and non-canonical coin systems are counterexamples that force DP instead.",
          ],
        },
      ],
      sources: [
        {
          label: "GeeksforGeeks — Greedy Algorithms",
          url: "https://www.geeksforgeeks.org/dsa/greedy-algorithms/",
        },
        {
          label: "CP-Algorithms — Scheduling One Machine",
          url: "https://cp-algorithms.com/schedules/schedule_one_machine.html",
        },
      ],
      attribution:
        "Synthesis of GeeksforGeeks' greedy survey and CP-Algorithms' single-machine scheduling notes, with the reach invariant and both proof styles derived here.",
    },
    {
      slug: "interval-scheduling",
      title: "Interval scheduling",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A recruiting platform books interview rooms from a list of requests. Each request is an interval <code>[start, end]</code>. The team needs three things: the largest number of interviews one room can host without overlap, the number of requests to drop so the rest fit in one room, and the number of rooms needed to host every request at once.</p>
            <p>All three are interval problems, and two of them are solved by the same greedy rule: sort by finish time and take anything that starts at or after the last finish. The third is solved by a sweep over start and end events. What connects them is that intervals are a special case of sets — they have a total order of endpoints — and that order is what makes the greedy proof work. For weighted intervals the same rule fails, and that failure is the boundary of this lesson.</p>
          `,
        },
        {
          kind: "concept",
          title: "Earliest finish time, and why earliest start loses",
          body: `
            <p>Sort the requests by end time. Keep <code>end</code>, the finish of the last accepted interview, initially negative infinity. Walk the sorted list: if <code>start &gt;= end</code>, accept the request and set <code>end</code> to its finish; otherwise skip it. The number accepted is the maximum number of non-overlapping intervals, and the number to drop is <code>n</code> minus that count.</p>
            <p>Trace <code>[[1, 2], [2, 3], [3, 4], [1, 3]]</code>. Sorted by finish: <code>[1, 2]</code>, <code>[2, 3]</code>, <code>[1, 3]</code>, <code>[3, 4]</code>. Accept <code>[1, 2]</code>, end = 2. <code>[2, 3]</code> starts at 2, accept, end = 3. <code>[1, 3]</code> starts before 3, skip. <code>[3, 4]</code> starts at 3, accept. Three accepted, one removed — the long <code>[1, 3]</code>.</p>
            <p>Sorting by start instead looks equally reasonable and is wrong. On <code>[[0, 10], [1, 2], [2, 3], [3, 4]]</code>, earliest-start takes <code>[0, 10]</code> and has no room left, for one interview. Earliest-finish takes the three short intervals for three. The long interval is the trap: it starts first and blocks everything.</p>
            <p>The compatible test uses <code>&gt;=</code> because <code>[1, 2]</code> and <code>[2, 3]</code> are conventionally non-overlapping — one ends exactly when the next begins. If the domain treats touching intervals as conflicts, the test becomes <code>&gt;</code>, and every test case with a shared endpoint changes meaning. Pick the convention once and state it.</p>
          `,
        },
        {
          kind: "concept",
          title: "The exchange argument, precisely",
          body: `
            <p>Let <code>g</code> be the interval with the earliest finish time overall, and let <code>O</code> be an optimal set of non-overlapping intervals. If <code>g</code> is in <code>O</code>, the first choice agrees. Otherwise let <code>o</code> be the interval in <code>O</code> with the earliest finish. Since <code>g</code> is globally earliest-finishing, <code>finish(g) &lt;= finish(o)</code>.</p>
            <p>Every other interval in <code>O</code> starts at or after <code>finish(o)</code>: if one started earlier but finished later it would overlap <code>o</code>, and if it finished earlier then <code>o</code> was not the earliest-finishing interval in <code>O</code>. Therefore <code>finish(g) &lt;= finish(o) &lt;= start(x)</code> for every other <code>x</code> in <code>O</code>, so replacing <code>o</code> with <code>g</code> keeps the set non-overlapping and the same size. The result is an optimal set containing <code>g</code>.</p>
            <p>Now apply the argument to the subproblem that begins after <code>finish(g)</code>. The remaining intervals are exactly those that start at or after that point, and the same earliest-finish rule is optimal on them by induction. The greedy set is therefore optimal at every prefix, which is the full statement: at each step, some optimal solution extends the choices made so far.</p>
            <p>The phrase "some optimal solution" matters. Greedy is not claiming to produce every optimal schedule — when two intervals finish at the same time, swapping them gives another optimal schedule. It claims one optimal schedule, and that is enough for the count. If the caller needs a canonical schedule, tie-break by start or by input order, but do not mistake the tie-break for part of the proof.</p>
          `,
        },
        {
          kind: "concept",
          title: "Rooms: the sweep line",
          body: `
            <p>The maximum number of interviews running at the same moment is a different question, and sorting by finish does not answer it. Create two events per interval: <code>(start, +1)</code> and <code>(end, -1)</code>. Sort by time, breaking ties with <code>-1</code> before <code>+1</code>, then sweep, adding the delta to a running count and recording the maximum.</p>
            <p>Trace <code>[[0, 30], [5, 10], [15, 20]]</code>. Events: <code>0:+1</code>, <code>5:+1</code>, <code>10:-1</code>, <code>15:+1</code>, <code>20:-1</code>, <code>30:-1</code>. The running count goes 1, 2, 1, 2, 1, 0; the maximum is 2, so two rooms are enough. The tie rule is the half-open convention: the interview ending at 10 frees the room before the one starting at 10 needs it, so <code>[5, 10]</code> and <code>[10, 15]</code> share a room.</p>
            <p>The sweep is <code>O(n log n)</code> for sorting <code>2n</code> events and <code>O(n)</code> extra space. There is an alternative that sorts starts and ends separately and walks two pointers, which is also <code>O(n log n)</code> and uses the same tie convention. Both are correct; the event version is harder to get wrong because the tie rule is written once, in the comparator, instead of being implicit in two pointer loops.</p>
            <p>Maximum overlap and maximum non-overlapping intervals are duals but not inverses. A single long interval has overlap 1 and can be the only interval in a one-room schedule; ten short disjoint intervals have overlap 1 and fill the room completely. The sweep answers "how many at once"; earliest-finish answers "how many in sequence".</p>
          `,
        },
        {
          kind: "concept",
          title: "Weighted intervals: where greedy dies",
          body: `
            <p>Give each interview a value and ask for the maximum-value non-overlapping set. Earliest-finish is no longer optimal. Take <code>[0, 10]</code> worth 100 and ten unit intervals <code>[0, 1], [1, 2], ..., [9, 10]</code> worth 1 each. Earliest-finish takes all ten unit intervals for 10; the optimum is the single long interval for 100. The unweighted proof fails at the swap: replacing the earliest-finishing interval with the greedy one preserved cardinality, but it does not preserve total value.</p>
            <p>The correct solution is dynamic programming. Sort by finish. For each interval <code>i</code>, let <code>p(i)</code> be the last interval that finishes at or before <code>start(i)</code>, found by binary search. Then <code>dp[i] = max(dp[i - 1], value[i] + dp[p(i)])</code>: either skip interval <code>i</code> or take it and add the best solution compatible with it. The answer is <code>dp[n]</code>, and the cost is <code>O(n log n)</code> for the sort and binary searches plus <code>O(n)</code> for the table.</p>
            <p>This is the same shape as the house-robber recurrence, with intervals instead of adjacent houses. Recognising it is the point: the greedy rule is a special case of the DP transition when all values are equal to 1. When they are not, the DP is the general solution and greedy is a heuristic with a counterexample.</p>
            <p>In an interview, say which problem you are solving. "Maximum number of intervals" takes the greedy proof in three lines. "Maximum weight" takes the recurrence, and offering greedy there is a correctness bug, not a simplification.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Earliest-finish: <code>O(n log n)</code> time for the sort, <code>O(n)</code> or <code>O(1)</code> space depending on whether the input may be reordered. Min removals is the same run with a counter. Meeting rooms: <code>O(n log n)</code> time for <code>2n</code> events, <code>O(n)</code> space. Weighted: <code>O(n log n)</code> time and <code>O(n)</code> space.</p>
            <p>The first failure is sorting by start. The second is using <code>&gt;</code> where the convention is <code>&gt;=</code>, which silently drops every back-to-back pair and undercounts by one per boundary. The third is updating <code>end</code> even when the interval is skipped — that moves the frontier forward and rejects compatible intervals for no reason.</p>
            <p>The fourth is the sweep tie rule. With <code>+1</code> before <code>-1</code> at the same timestamp, every shared endpoint looks like an overlap, and a schedule that needs one room reports two. The fifth is mutating the caller's array with <code>sort</code>; if the caller reuses the original order, it is gone. Copy before sorting when the input is borrowed.</p>
            <p>The sixth is applying the greedy rule to weighted intervals. The counterexample is small enough to fit in a sentence, which is exactly why an interviewer will ask for it. The seventh is assuming the greedy count identifies a unique schedule; it does not, and tests that compare sets instead of sizes will fail on valid ties.</p>
          `,
        },
        {
          kind: "visual",
          title: "Earliest finish accepts the short intervals",
          frames: [
            {
              id: "f1",
              kind: "array",
              caption:
                "Sorted by finish, accept the short intervals and drop the long one: ends 2, 3, 3, 4.",
              state: {
                kind: "array",
                values: [2, 3, 3, 4],
                highlight: [0, 1, 3],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Minimum removals and meeting rooms",
          language: "javascript",
          starter: `function eraseOverlapIntervals(intervals) {
  // TODO: sort by finish, keep the last end, count the skips.
  return 0;
}

function minMeetingRooms(intervals) {
  // TODO: sweep start and end events; end before start at a tie.
  return 0;
}

console.log(eraseOverlapIntervals([[1, 2], [2, 3], [3, 4], [1, 3]]));
console.log(minMeetingRooms([[0, 30], [5, 10], [15, 20]]));`,
          solution: `function eraseOverlapIntervals(intervals) {
  const sorted = [...intervals].sort((a, b) => a[1] - b[1]);
  let removed = 0;
  let end = -Infinity;
  for (const [start, finish] of sorted) {
    if (start >= end) end = finish;
    else removed++;
  }
  return removed;
}

function minMeetingRooms(intervals) {
  const events = [];
  for (const [start, finish] of intervals) {
    events.push([start, 1]);
    events.push([finish, -1]);
  }
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let current = 0;
  let best = 0;
  for (const [, delta] of events) {
    current += delta;
    best = Math.max(best, current);
  }
  return best;
}

console.log(eraseOverlapIntervals([[1, 2], [2, 3], [3, 4], [1, 3]])); // 1
console.log(minMeetingRooms([[0, 30], [5, 10], [15, 20]])); // 2`,
          tests: [
            { input: "eraseOverlapIntervals([])", expected: "0" },
            {
              input: "eraseOverlapIntervals([[1,2],[2,3],[3,4],[1,3]])",
              expected: "1",
            },
            {
              input: "eraseOverlapIntervals([[1,2],[1,2],[1,2]])",
              expected: "2",
            },
            { input: "eraseOverlapIntervals([[1,2]])", expected: "0" },
            { input: "eraseOverlapIntervals([[1,2],[2,3]])", expected: "0" },
            {
              input: "eraseOverlapIntervals([[1,10],[2,3],[3,4]])",
              expected: "1",
            },
            {
              input: "minMeetingRooms([[0,30],[5,10],[15,20]])",
              expected: "2",
            },
            { input: "minMeetingRooms([[7,10],[2,4]])", expected: "1" },
            { input: "minMeetingRooms([])", expected: "0" },
            { input: "minMeetingRooms([[1,5],[5,10]])", expected: "1" },
            { input: "minMeetingRooms([[1,10],[2,3],[3,4]])", expected: "2" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Write the exchange argument for earliest-finish in your own words, including why the replacement interval cannot conflict with the rest of the optimal solution. Then give one input where sorting by start returns a different count.",
        },
        {
          kind: "recap",
          points: [
            "Sort by finish time; accept an interval when its start is at or after the last accepted finish.",
            "The exchange argument replaces the earliest-finishing interval of an optimal set, preserving compatibility and size.",
            "Min removals is n minus the maximum non-overlapping count.",
            "Maximum concurrent intervals is a sweep over start/end events, with ends processed before starts at a tie.",
            "Weighted intervals are not greedy — they need the skip-or-take DP recurrence.",
          ],
        },
      ],
      sources: [
        {
          label: "GeeksforGeeks — Activity Selection Problem",
          url: "https://www.geeksforgeeks.org/dsa/activity-selection-problem-greedy-algo-1/",
        },
        {
          label: "CP-Algorithms — Scheduling One Machine",
          url: "https://cp-algorithms.com/schedules/schedule_one_machine.html",
        },
      ],
      attribution:
        "Synthesis of GeeksforGeeks' activity-selection walkthrough and CP-Algorithms' single-machine scheduling notes, with the exchange proof and sweep tie rule derived here.",
    },
    {
      slug: "classic-greedy",
      title: "Classic greedy problems",
      sections: [
        {
          kind: "scenario",
          title: "The problem",
          body: `
            <p>A logistics platform loads a cargo hold and a media service compresses a text archive. The hold has a weight capacity and accepts divisible cargo — grain, fuel, sand — so a partial load is allowed. The compression service must assign a binary code to every symbol in a frequency table and minimise the total bits of the archive.</p>
            <p>Both are classic greedy problems with the same proof shape as interval scheduling: sort or prioritise by a single key, commit to the best local choice, and show by exchange that no optimal solution disagrees. For cargo the key is value per unit of weight. For compression the key is frequency, but the choice is not "take the largest" — it is "merge the two smallest", repeated until one tree remains. That inversion is what makes Huffman interesting: the locally best action is to combine the weakest symbols, because they can afford the longest codes.</p>
          `,
        },
        {
          kind: "concept",
          title: "Fractional knapsack: density ordering",
          body: `
            <p>Each item has a weight <code>w</code> and a value <code>v</code>; the ratio <code>v / w</code> is its density. Sort by density descending. For each item, take as much as the remaining capacity allows: the whole item if it fits, otherwise a fraction that exactly fills the hold, then stop. The value returned is the sum of the taken portions.</p>
            <p>Trace capacity 50 with items <code>(10, 60)</code>, <code>(20, 100)</code>, <code>(30, 120)</code>. Densities are 6, 5 and 4. Take the first whole: 60, capacity 40. Take the second whole: 100, capacity 20. Take 20 of the 30 units at density 4: 80, capacity 0. Total 240. The greedy choice at each step is the highest-density remaining item, and the fractional step is what lets the last choice exactly fill the capacity.</p>
            <p>The exchange argument is one line: if an optimal load contains a unit of a lower-density item while a higher-density item is not fully loaded, swap that unit. Weight is unchanged and value does not decrease, so some optimal load agrees with the greedy first choice; induct on the remaining capacity. The argument requires divisibility. With whole items there is no unit to swap — the item is either in or out — which is precisely where the counterexample in the previous lesson lives.</p>
            <p>Zero-weight items need a decision before the sort. A positive-value, zero-weight item is free value and should be taken whole; a zero-value, zero-weight item is irrelevant. Computing <code>v / w</code> without that guard yields <code>Infinity</code> or <code>NaN</code> and can sort unpredictably. Decide the convention, encode it, and test it.</p>
          `,
        },
        {
          kind: "concept",
          title: "Huffman: merge the two smallest",
          body: `
            <p>Huffman coding builds a binary tree whose leaves are symbols and whose root-to-leaf paths are the codes. Start with one node per symbol, weighted by frequency. Repeatedly remove the two nodes with the smallest weights, create a parent whose weight is their sum, and insert it. When one node remains, read the code by walking from the root, assigning 0 and 1 to the two edges.</p>
            <p>Trace frequencies <code>a: 5, b: 9, c: 12, d: 13, e: 16, f: 45</code>. Merge 5 + 9 = 14. Merge 12 + 13 = 25. Merge 14 + 16 = 30. Merge 25 + 30 = 55. Merge 45 + 55 = 100. The resulting depths are: f at depth 1, c and d at depth 3, e at depth 3, a and b at depth 4. The weighted path length is <code>45·1 + 12·3 + 13·3 + 16·3 + 5·4 + 9·4 = 224</code> bits. A fixed 3-bit code for six symbols needs 300 bits, so the tree saves about a quarter of the archive before any other compression.</p>
            <p>The codes are prefix-free: no codeword is a prefix of another, because every symbol is a leaf and no leaf is an ancestor of another leaf. That is what makes decoding unambiguous — read bits until a leaf, emit the symbol, restart at the root. The decoder needs the same tree, so the tree (or the frequency table) must travel with the payload; the 224-bit figure excludes that header.</p>
            <p>Ties are free. If two nodes have equal weight, either merge order produces an optimal tree with the same weighted path length, though the individual codewords differ. A deterministic tie-break — by symbol, by insertion order — is still worth adding so tests and reproductions agree.</p>
          `,
        },
        {
          kind: "concept",
          title: "Why merging the smallest is optimal",
          body: `
            <p>The proof has two steps. First, in some optimal tree the two least frequent symbols are siblings at maximum depth. Take any optimal tree and look at a deepest leaf <code>x</code>; its sibling <code>y</code> is also a leaf (otherwise the tree would have a deeper leaf). Let <code>a</code> and <code>b</code> be the two least frequent symbols. Swapping labels so that <code>a</code> sits at <code>x</code> and <code>b</code> at <code>y</code> cannot increase the weighted path length: the least frequent symbols move to the deepest positions, and any increase from moving the previous labels to shallower positions is bounded by the decrease from moving <code>a</code> and <code>b</code> deeper. This is another exchange argument, with positions instead of items.</p>
            <p>Second, contract <code>a</code> and <code>b</code> into a single meta-symbol with frequency <code>f(a) + f(b)</code>. Any tree for the contracted problem expands to a tree for the original by giving the meta-symbol two children, and the weighted path length increases by exactly <code>f(a) + f(b)</code> — the merged weight. So an optimal tree for the contracted problem expands to an optimal tree for the original. The greedy merge is therefore safe, and induction on the number of symbols finishes the proof.</p>
            <p>A useful consequence: the total weighted path length equals the sum of all merge weights. Every merged node contributes its weight once, and that weight is the sum of the frequencies below it. For the trace, 14 + 25 + 30 + 55 + 100 = 224, matching the depth calculation. This identity is how implementations compute the answer without materialising the tree.</p>
            <p>Huffman is optimal among prefix codes for a known frequency table. It is not optimal among all compression schemes, and it is not adaptive: the table must be known before the tree is built. Those are different problems, and claiming more than the theorem says is a common interview overreach.</p>
          `,
        },
        {
          kind: "concept",
          title: "Implementation: heap, determinism, boundaries",
          body: `
            <p>The repeated "remove two smallest, insert their sum" is a priority queue, which gives <code>O(n log n)</code>: <code>n - 1</code> merges, each with two extractions and one insertion. Re-sorting the array after every merge is <code>O(n² log n)</code> in the worst case and is the usual reason a correct implementation times out. A binary heap is enough; no balanced tree is required.</p>
            <p>Two boundary cases need explicit handling. An empty frequency table has no symbols and no bits — return 0. A table with one symbol still needs one bit per character in practice: a code of length zero would decode to the symbol without reading anything, which cannot be distinguished from end-of-file. The convention is one bit, and the implementation should say so rather than silently returning zero.</p>
            <p>Overflow is not a JavaScript concern at realistic sizes — frequencies and merge sums stay far below <code>2^53</code> — but it is in fixed-width languages, where the sum of frequencies can exceed a 32-bit accumulator for large archives. Use 64-bit integers for the merged weight when porting. The tree itself has <code>2n - 1</code> nodes, so <code>O(n)</code> memory is unavoidable if the codes are materialised; computing only the total bit count needs <code>O(n)</code> for the heap and no tree.</p>
            <p>For fractional knapsack the implementation detail is the fraction: take <code>min(remaining, weight)</code>, add <code>take * value / weight</code>, and decrement the remaining capacity. Floating-point results are exact only when the arithmetic is exact; tests should compare with a tolerance or choose instances whose answers are integers. The examples here are chosen so the expected values are exact.</p>
          `,
        },
        {
          kind: "concept",
          title: "What it costs, and where it breaks",
          body: `
            <p>Fractional knapsack: <code>O(n log n)</code> time for the density sort, <code>O(n)</code> space if the input is copied, <code>O(1)</code> extra if it may be reordered. Huffman: <code>O(n log n)</code> time with a binary heap, <code>O(n)</code> space for the heap and tree; the weighted path length can be computed in the same pass without storing the tree.</p>
            <p>The first failure is applying density ordering to indivisible items. The second is forgetting the fractional remainder: stopping when the next item does not fit leaves capacity unused and returns a lower value; the correct behaviour is to take the fraction that fills the hold. The third is dividing by zero weight without a convention.</p>
            <p>For Huffman, the first failure is merging the two largest or merging the smallest with an arbitrary other node. The second is re-sorting instead of using a heap, which is correct but slow. The third is decoding with a code table that is not prefix-free — for example assigning codes by frequency rank rather than by tree path — which makes the stream ambiguous.</p>
            <p>The fourth is the single-symbol case, where a zero-length code is tempting and wrong. The fifth is forgetting that the decoder needs the tree or the frequency table; the compressed payload alone cannot be decoded. The sixth is assuming Huffman is optimal for every compression problem. It is optimal for prefix codes on a known table, and that is the claim to state.</p>
          `,
        },
        {
          kind: "visual",
          title: "Huffman merges the two smallest",
          frames: [
            {
              id: "f1",
              kind: "heap",
              caption:
                "Huffman starts with frequencies 5, 9, 12, 13, 16, 45; the first merge takes the two smallest, 5 and 9.",
              state: {
                kind: "heap",
                values: [5, 9, 12, 13, 16, 45],
                highlight: [0, 1],
              },
            },
            {
              id: "f2",
              kind: "heap",
              caption:
                "Merge 12 and 13 into 25, then 14 and 16 into 30; keep merging the two smallest until one node remains.",
              state: {
                kind: "heap",
                values: [14, 12, 13, 16, 45],
                highlight: [1, 2],
              },
            },
          ],
        },
        {
          kind: "code",
          title: "Fractional knapsack and Huffman bit length",
          language: "javascript",
          starter: `function fractionalKnapsack(items, capacity) {
  // TODO: sort by value / weight, take whole items, then the fraction.
  return 0;
}

function huffmanBits(freqs) {
  // TODO: merge the two smallest with a min-heap; sum every merge.
  return 0;
}

console.log(fractionalKnapsack([{ weight: 10, value: 60 }, { weight: 20, value: 100 }, { weight: 30, value: 120 }], 50));
console.log(huffmanBits([5, 9, 12, 13, 16, 45]));`,
          solution: `function fractionalKnapsack(items, capacity) {
  const sorted = [...items].sort((a, b) => b.value / b.weight - a.value / a.weight);
  let remaining = capacity;
  let total = 0;
  for (const item of sorted) {
    if (item.weight === 0) {
      total += item.value;
      continue;
    }
    const take = Math.min(remaining, item.weight);
    total += (take * item.value) / item.weight;
    remaining -= take;
    if (remaining === 0) break;
  }
  return total;
}

class MinHeap {
  constructor() {
    this.data = [];
  }
  push(value) {
    this.data.push(value);
    let i = this.data.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.data[parent] <= this.data[i]) break;
      [this.data[parent], this.data[i]] = [this.data[i], this.data[parent]];
      i = parent;
    }
  }
  pop() {
    const data = this.data;
    const top = data[0];
    const last = data.pop();
    if (data.length > 0) {
      data[0] = last;
      let i = 0;
      for (;;) {
        const left = 2 * i + 1;
        const right = left + 1;
        let smallest = i;
        if (left < data.length && data[left] < data[smallest]) smallest = left;
        if (right < data.length && data[right] < data[smallest]) smallest = right;
        if (smallest === i) break;
        [data[i], data[smallest]] = [data[smallest], data[i]];
        i = smallest;
      }
    }
    return top;
  }
  get size() {
    return this.data.length;
  }
}

function huffmanBits(freqs) {
  const heap = new MinHeap();
  for (const f of freqs) if (f > 0) heap.push(f);
  if (heap.size === 0) return 0;
  if (heap.size === 1) return heap.pop();
  let total = 0;
  while (heap.size > 1) {
    const a = heap.pop();
    const b = heap.pop();
    const merged = a + b;
    total += merged;
    heap.push(merged);
  }
  return total;
}

console.log(fractionalKnapsack([{ weight: 10, value: 60 }, { weight: 20, value: 100 }, { weight: 30, value: 120 }], 50)); // 240
console.log(huffmanBits([5, 9, 12, 13, 16, 45])); // 224`,
          tests: [
            {
              input:
                "fractionalKnapsack([{weight:10,value:60},{weight:20,value:100},{weight:30,value:120}], 50)",
              expected: "240",
            },
            { input: "fractionalKnapsack([], 10)", expected: "0" },
            {
              input: "fractionalKnapsack([{weight:10,value:30}], 0)",
              expected: "0",
            },
            {
              input: "fractionalKnapsack([{weight:10,value:30}], 5)",
              expected: "15",
            },
            {
              input: "fractionalKnapsack([{weight:0,value:100}], 10)",
              expected: "100",
            },
            { input: "huffmanBits([])", expected: "0" },
            { input: "huffmanBits([1])", expected: "1" },
            { input: "huffmanBits([45])", expected: "45" },
            { input: "huffmanBits([1,1])", expected: "2" },
            { input: "huffmanBits([1,1,1,1])", expected: "8" },
            { input: "huffmanBits([5,9,12,13,16,45])", expected: "224" },
          ],
        },
        {
          kind: "your_turn",
          prompt:
            "Explain why the fractional-knapsack exchange fails for 0/1 items in one sentence. Then state the Huffman contraction argument: why does merging the two smallest frequencies preserve optimality?",
        },
        {
          kind: "recap",
          points: [
            "Fractional knapsack sorts by value per weight and takes the fraction that fills the hold.",
            "The density exchange argument needs divisibility; 0/1 knapsack is where it fails.",
            "Huffman merges the two smallest frequencies; the total bit count equals the sum of merge weights.",
            "Huffman is optimal for prefix codes on a known frequency table, not for compression in general.",
          ],
        },
      ],
      sources: [
        {
          label: "GeeksforGeeks — Huffman Coding",
          url: "https://www.geeksforgeeks.org/dsa/huffman-coding-greedy-algo-3/",
        },
        {
          label: "GeeksforGeeks — Greedy Algorithms",
          url: "https://www.geeksforgeeks.org/dsa/greedy-algorithms/",
        },
      ],
      attribution:
        "Synthesis of GeeksforGeeks' Huffman walkthrough and greedy survey, with the contraction proof and merge-weight identity derived here.",
    },
  ],
  interviewByte: {
    shape: "When is a greedy choice safe?",
    strongAnswer:
      "When the problem has optimal substructure and the greedy choice property; prove it by exchange or by staying ahead, and name the counterexample if it fails.",
    trap: "Applying greedy to 0/1 knapsack or a non-canonical coin system, and calling a backtracking search greedy.",
  },
  recap: [
    "Greedy is a proof obligation: exchange or staying ahead.",
    "Intervals: earliest finish for count, sweep for concurrency, DP for weights.",
    "Fractional knapsack is density-safe; 0/1 is not.",
    "Huffman merges the two smallest; total bits equal the merge-weight sum.",
  ],
  attribution:
    "Synthesis of GeeksforGeeks and CP-Algorithms greedy material, with proofs derived here.",
};
