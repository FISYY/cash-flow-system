
(function (global) {
    "use strict";

    const DAYS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
    const MONTHS = [
        "Januari", "Februari", "Maret", "April", "Mei", "Juni",
        "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    ];

    function parseLocal(iso) {
        const [y, m, d] = String(iso).split("-").map(Number);
        return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
    }

    function toISO(dt) {
        const y = dt.getFullYear();
        const m = String(dt.getMonth() + 1).padStart(2, "0");
        const d = String(dt.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    }

    function addDays(iso, offset) {
        const d = parseLocal(iso);
        d.setDate(d.getDate() + offset);
        return toISO(d);
    }

    function mondayOf(iso) {
        const d = parseLocal(iso);
        const day = d.getDay();
        const diff = day === 0 ? -6 : 1 - day;
        d.setDate(d.getDate() + diff);
        return toISO(d);
    }

    function monthKeyOf(iso) {
        return String(iso).slice(0, 7);
    }

    function monthBounds(monthKey) {
        const [y, m] = monthKey.split("-").map(Number);
        const start = new Date(y, m - 1, 1, 12, 0, 0, 0);
        const end = new Date(y, m, 0, 12, 0, 0, 0);
        return { startISO: toISO(start), endISO: toISO(end), daysInMonth: end.getDate() };
    }

    function shiftMonth(monthKey, delta) {
        const [y, m] = monthKey.split("-").map(Number);
        const d = new Date(y, m - 1 + delta, 1, 12, 0, 0, 0);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    }

    function monthLabel(monthKey) {
        const [y, m] = monthKey.split("-").map(Number);
        return `${MONTHS[(m || 1) - 1]} ${y}`;
    }

    function shortDate(iso) {
        const d = parseLocal(iso);
        return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    }

    function dayName(iso) {
        return DAYS[parseLocal(iso).getDay()];
    }

    function withRunningBalance(transactions, openingBalance) {
        const asc = [...transactions].sort((a, b) => {
            if (a.date !== b.date) return a.date.localeCompare(b.date);
            return (a.createdAt || 0) - (b.createdAt || 0) || a.id.localeCompare(b.id);
        });

        let balance = Number(openingBalance) || 0;
        return asc.map((tx) => {
            const amount = Number(tx.amount) || 0;
            balance += tx.type === "IN" ? amount : -amount;
            return { ...tx, balanceAfter: balance };
        });
    }

    function summarize(list) {
        let cashIn = 0;
        let cashOut = 0;
        let revenue = 0;
        let cogs = 0;
        let opex = 0;
        let nonOpIn = 0;
        let nonOpOut = 0;
        let inCount = 0;
        let outCount = 0;

        list.forEach((tx) => {
            const amt = Number(tx.amount) || 0;
            if (tx.type === "IN") {
                cashIn += amt;
                inCount++;
                if (tx.group === "REVENUE") revenue += amt;
                else nonOpIn += amt;
            } else {
                cashOut += amt;
                outCount++;
                if (tx.group === "COGS") cogs += amt;
                else if (tx.group === "OPEX") opex += amt;
                else nonOpOut += amt;
            }
        });

        const grossProfit = revenue - cogs;
        const grossMargin = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
        const totalCost = cogs + opex;
        const netProfit = grossProfit - opex;
        const netMargin = revenue > 0 ? (netProfit / revenue) * 100 : 0;
        const nonOpNet = nonOpIn - nonOpOut;
        const netCashFlow = cashIn - cashOut;

        return {
            cashIn,
            cashOut,
            revenue,
            cogs,
            opex,
            totalCost,
            nonOpIn,
            nonOpOut,
            nonOpNet,
            grossProfit,
            grossMargin,
            netProfit,
            netMargin,
            netCashFlow,
            inCount,
            outCount,
            count: inCount + outCount,
        };
    }

    function inRange(list, startISO, endISO) {
        return list.filter((tx) => tx.date >= startISO && tx.date <= endISO);
    }

    function growthPct(curr, prev) {
        if (prev === 0) return curr === 0 ? 0 : null;
        return ((curr - prev) / Math.abs(prev)) * 100;
    }

    function weeklyReport(list, startISO) {
        const endISO = addDays(startISO, 6);
        const days = [];

        for (let i = 0; i < 7; i++) {
            const date = addDays(startISO, i);
            const dayItems = list.filter((tx) => tx.date === date);
            days.push({
                date,
                dayName: dayName(date),
                shortDate: shortDate(date),
                ...summarize(dayItems),
            });
        }

        const totals = summarize(inRange(list, startISO, endISO));
        const prevTotals = summarize(inRange(list, addDays(startISO, -7), addDays(startISO, -1)));
        const bestDay = days.reduce(
            (best, cur) => (!best || cur.netProfit > best.netProfit ? cur : best),
            null
        );

        return {
            startISO,
            endISO,
            days,
            totals,
            bestDay,
            avgDailyProfit: totals.netProfit / 7,
            revGrowth: growthPct(totals.revenue, prevTotals.revenue),
            profitGrowth: growthPct(totals.netProfit, prevTotals.netProfit),
        };
    }

    function monthlyReport(list, monthKey) {
        const { startISO, endISO, daysInMonth } = monthBounds(monthKey);
        const items = inRange(list, startISO, endISO);
        const totals = summarize(items);

        const prevKey = shiftMonth(monthKey, -1);
        const prevB = monthBounds(prevKey);
        const prevTotals = summarize(inRange(list, prevB.startISO, prevB.endISO));

        const mShort = MONTHS[Number(monthKey.slice(5)) - 1].slice(0, 3);
        const ranges = [
            { label: "Minggu 1", from: 1, to: 7 },
            { label: "Minggu 2", from: 8, to: 14 },
            { label: "Minggu 3", from: 15, to: 21 },
            { label: "Minggu 4", from: 22, to: 28 },
        ];
        if (daysInMonth > 28) {
            ranges.push({ label: "Minggu 5", from: 29, to: daysInMonth });
        }

        const weeks = ranges.map((r) => {
            const wStart = `${monthKey}-${String(r.from).padStart(2, "0")}`;
            const wEnd = `${monthKey}-${String(r.to).padStart(2, "0")}`;
            return {
                label: r.label,
                rangeText: `${String(r.from).padStart(2, "0")}–${String(r.to).padStart(2, "0")} ${mShort}`,
                startISO: wStart,
                endISO: wEnd,
                ...summarize(inRange(items, wStart, wEnd)),
            };
        });

        return {
            monthKey,
            label: monthLabel(monthKey),
            startISO,
            endISO,
            items,
            totals,
            weeks,
            revGrowth: growthPct(totals.revenue, prevTotals.revenue),
            profitGrowth: growthPct(totals.netProfit, prevTotals.netProfit),
        };
    }

    function sumByField(list, field) {
        const map = {};
        list.forEach((tx) => {
            const key = tx[field] || "Lainnya";
            map[key] = (map[key] || 0) + (Number(tx.amount) || 0);
        });
        return Object.entries(map)
            .map(([name, amount]) => ({ name, amount }))
            .sort((a, b) => b.amount - a.amount);
    }

    global.KasCalc = {
        addDays,
        mondayOf,
        monthKeyOf,
        monthBounds,
        shiftMonth,
        shortDate,
        withRunningBalance,
        summarize,
        inRange,
        weeklyReport,
        monthlyReport,
        sumByField,
    };
})(window);