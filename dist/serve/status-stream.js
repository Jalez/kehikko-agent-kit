const START = '\u001b]7501;';
export class StatusStream {
    limit;
    constructor(limit) {
        this.limit = limit;
    }
    carry = '';
    feed(chunk) {
        const text = this.carry + chunk;
        this.carry = '';
        const out = [];
        let from = 0;
        for (;;) {
            const at = text.indexOf(START, from);
            if (at < 0) {
                const tail = text.slice(Math.max(from, text.length - START.length + 1));
                const cut = [...Array(tail.length).keys()].map((i) => tail.slice(i)).find((one) => START.startsWith(one));
                if (cut)
                    this.carry = cut;
                break;
            }
            const bodyAt = at + START.length;
            const st = text.indexOf('\u001b\\', bodyAt);
            const bel = text.indexOf('\u0007', bodyAt);
            const end = st < 0 ? bel : bel < 0 ? st : Math.min(st, bel);
            if (end < 0) {
                if (text.length - at <= this.limit)
                    this.carry = text.slice(at);
                break;
            }
            out.push(text.slice(bodyAt, end));
            from = end + (end === st ? 2 : 1);
        }
        return out;
    }
}
