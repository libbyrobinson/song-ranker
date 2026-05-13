class InteractiveMergeSort {
  constructor(items, replayDecisions = []) {
    this.items        = items;
    this.decisions    = [];
    this.comparisonsDone = 0;
    this._resolver    = null;
    this._replay      = [...replayDecisions];
    this._promise     = this._sort([...items]).then(sorted => { this.sorted = sorted; });
  }

  async _sort(arr) {
    if (arr.length <= 1) return arr;
    const mid   = Math.floor(arr.length / 2);
    const left  = await this._sort(arr.slice(0, mid));
    const right = await this._sort(arr.slice(mid));
    return this._merge(left, right);
  }

  async _merge(left, right) {
    const result = [];
    let i = 0, j = 0;
    while (i < left.length && j < right.length) {
      const winner = await this._askUser(left[i], right[j]);
      this.comparisonsDone++;
      if (winner === 'a') result.push(left[i++]);
      else                result.push(right[j++]);
    }
    return result.concat(left.slice(i)).concat(right.slice(j));
  }

  _askUser(a, b) {
    if (this._replay.length > 0) return Promise.resolve(this._replay.shift());
    this.current = { a, b };
    return new Promise(resolve => { this._resolver = resolve; });
  }

  choose(side) {
    if (this._resolver) {
      this.decisions.push(side);
      const resolve  = this._resolver;
      this._resolver = null;
      this.current   = null;
      resolve(side);
    }
  }

  isDone() { return this.sorted !== undefined; }
}
