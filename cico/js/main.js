/* ==========================================================================
   WALLETKU — UI CONTROLLER
   Menangani render dashboard, chart interaktif, CRUD drawer, tema & export
   ========================================================================== */
(function () {
    "use strict";

    const Data = window.KasData;
    const Calc = window.KasCalc;

    let state = Data.loadState();
    const todayISO = Data.toISODate(new Date());
    const thisMonthKey = Calc.monthKeyOf(todayISO);

    let weekMode = "rolling";
    let weekStartISO = Calc.addDays(todayISO, -6);
    let activeMonthKey = thisMonthKey;
    let confirmAction = null;

    function esc(str) {
        const s = str === null || str === undefined ? "" : String(str);
        const amp = String.fromCharCode(38); // karakter '&' aman dari auto-decode saat copy-paste
        return s
            .replace(/&/g, amp + "amp;")
            .replace(/</g, amp + "lt;")
            .replace(/>/g, amp + "gt;")
            .replace(/"/g, amp + "quot;")
            .replace(/'/g, amp + "#39;");
    }
    function rp(num) {
        const n = Math.round(Number(num) || 0);
        const formatted = Math.abs(n).toLocaleString("id-ID");
        return n < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
    }

    function rpCompact(num) {
        const n = Number(num) || 0;
        const abs = Math.abs(n);
        const sign = n < 0 ? "-" : "";
        if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}jt`;
        if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}rb`;
        return `${sign}${Math.round(abs)}`;
    }

    function growthText(pct, target) {
        if (pct === null) return `Periode baru (${target})`;
        return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}% vs ${target}`;
    }

    function groupText(group) {
        const map = {
            REVENUE: "Pendapatan",
            COGS: "HPP",
            OPEX: "Operasional",
            NON_OP: "Non-Op",
        };
        return map[group] || group;
    }

    function toast(msg) {
        const wrap = document.getElementById("toast-wrap");
        const el = document.createElement("div");
        el.className = "toast";
        el.textContent = msg;
        wrap.appendChild(el);
        setTimeout(() => {
            el.style.opacity = "0";
            el.style.transform = "translateY(8px)";
            el.style.transition = "all 0.25s ease";
            setTimeout(() => el.remove(), 260);
        }, 2700);
    }

    function askConfirm(text, onYes) {
        document.getElementById("confirm-text").textContent = text;
        confirmAction = onYes;
        document.getElementById("confirm-overlay").classList.add("open");
    }

    function closeConfirm() {
        document.getElementById("confirm-overlay").classList.remove("open");
        confirmAction = null;
    }

    /* ======================================================================
       TEMA & NAVIGASI
    ====================================================================== */
    function applyTheme(theme) {
        document.documentElement.setAttribute("data-theme", theme);
        const btn = document.getElementById("btn-theme-toggle");
        if (btn) btn.textContent = theme === "dark" ? "Mode Terang" : "Mode Gelap";
        Data.saveTheme(theme);
    }

    function moveNavIndicator(tabEl) {
        const ind = document.getElementById("nav-indicator");
        if (!ind || !tabEl) return;
        ind.style.width = `${tabEl.offsetWidth}px`;
        ind.style.transform = `translateX(${tabEl.offsetLeft - 4}px)`;
    }

    function switchTab(tabName) {
        const tabs = document.querySelectorAll(".nav-tab");
        const panels = document.querySelectorAll(".view-panel");
        let chosen = null;

        tabs.forEach((t) => {
            const active = t.dataset.tab === tabName;
            t.classList.toggle("active", active);
            if (active) chosen = t;
        });

        panels.forEach((p) => p.classList.toggle("active", p.id === `view-${tabName}`));
        moveNavIndicator(chosen);
    }

    function renderBarList(el, rows, cls) {
        if (!rows || rows.length === 0) {
            el.innerHTML = `<p class="sub-line">Belum ada transaksi pada periode ini.</p>`;
            return;
        }
        const total = rows.reduce((s, r) => s + r.amount, 0) || 1;
        el.innerHTML = rows
            .slice(0, 5)
            .map((r) => {
                const pct = Math.round((r.amount / total) * 100);
                return `
                <div>
                    <div class="bar-row-top">
                        <span>${esc(r.name)}</span>
                        <strong>${rp(r.amount)} (${pct}%)</strong>
                    </div>
                    <div class="track"><div class="fill ${cls}" style="width:${pct}%"></div></div>
                </div>`;
            })
            .join("");
    }

    /* ======================================================================
       1. RENDER OVERVIEW
    ====================================================================== */
    function renderOverview(ledger) {
        const balanceNow =
            ledger.length > 0
                ? ledger[ledger.length - 1].balanceAfter
                : Number(state.settings.openingBalance) || 0;

        const mRep = Calc.monthlyReport(ledger, thisMonthKey);
        const wRep = Calc.weeklyReport(ledger, Calc.addDays(todayISO, -6));

        document.getElementById("ov-period-chip").textContent = mRep.label;
        document.getElementById("ov-balance").textContent = rp(balanceNow);
        document.getElementById("ov-balance-sub").textContent =
            `Saldo awal: ${rp(state.settings.openingBalance)}`;

        document.getElementById("ov-cashin").textContent = rp(mRep.totals.cashIn);
        document.getElementById("ov-cashin-sub").textContent = `${mRep.totals.inCount} transaksi masuk`;

        document.getElementById("ov-cashout").textContent = rp(mRep.totals.cashOut);
        document.getElementById("ov-cashout-sub").textContent =
            `HPP ${rpCompact(mRep.totals.cogs)} • OPEX ${rpCompact(mRep.totals.opex)}`;

        const np = document.getElementById("ov-netprofit");
        np.textContent = rp(mRep.totals.netProfit);
        np.className = `kpi-value ${mRep.totals.netProfit >= 0 ? "text-in" : "text-out"}`;
        document.getElementById("ov-netprofit-sub").textContent =
            `Net Margin ${mRep.totals.netMargin.toFixed(1)}%`;

        // Chart 7 hari
        const chart = document.getElementById("ov-chart");
        const tip = document.getElementById("ov-chart-tip");
        const maxV = Math.max(100000, ...wRep.days.map((d) => Math.max(d.cashIn, d.cashOut)));

        chart.innerHTML = wRep.days
            .map((d, i) => {
                const hIn = Math.max(3, Math.round((d.cashIn / maxV) * 148));
                const hOut = Math.max(3, Math.round((d.cashOut / maxV) * 148));
                return `
                <div class="bar-col" data-i="${i}">
                    <div class="bar-pair">
                        <div class="b-item in" style="height:${hIn}px"></div>
                        <div class="b-item out" style="height:${hOut}px"></div>
                    </div>
                    <span class="bar-label">${d.dayName}<br>${d.shortDate}</span>
                </div>`;
            })
            .join("");

        chart.querySelectorAll(".bar-col").forEach((col) => {
            col.addEventListener("mouseenter", () => {
                const d = wRep.days[Number(col.dataset.i)];
                tip.innerHTML = `<strong>${d.dayName}, ${d.shortDate}</strong><br>In: ${rp(d.cashIn)}<br>Out: ${rp(d.cashOut)}<br>Laba: ${rp(d.netProfit)}`;
                tip.classList.remove("hidden");
            });
            col.addEventListener("mouseleave", () => tip.classList.add("hidden"));
        });

        // Komparasi Minggu vs Bulan
        document.getElementById("ov-compare").innerHTML = `
            <div class="compare-row"><span>Cash In 7 Hari Terakhir</span><strong class="text-in">${rp(wRep.totals.cashIn)}</strong></div>
            <div class="compare-row"><span>Laba Bersih 7 Hari Terakhir</span><strong>${rp(wRep.totals.netProfit)}</strong></div>
            <div class="compare-row"><span>Net Cash Flow Bulan Ini</span><strong>${rp(mRep.totals.netCashFlow)}</strong></div>
        `;

        // Mutasi Bersih per Akun (seluruh transaksi di luar saldo awal)
        const accHtml = Data.ACCOUNTS.map((acc) => {
            const sub = ledger.filter((t) => t.account === acc);
            const net = Calc.summarize(sub).netCashFlow;
            return `<div class="compare-row"><span>${esc(acc)}</span><strong class="${net >= 0 ? "text-in" : "text-out"}">${rp(net)}</strong></div>`;
        }).join("");
        document.getElementById("ov-accounts").innerHTML = accHtml;

        // Top Pengeluaran Usaha Bulan Ini
        const opOut = mRep.items.filter((t) => t.type === "OUT" && t.group !== "NON_OP");
        renderBarList(document.getElementById("ov-top-out"), Calc.sumByField(opOut, "category"), "out");

        // 5 Transaksi Terakhir
        const latest = [...ledger].reverse().slice(0, 5);
        const recBody = document.getElementById("ov-recent-body");
        recBody.innerHTML = latest.length === 0
            ? `<tr><td colspan="4" class="empty">Belum ada transaksi tercatat.</td></tr>`
            : latest
                  .map(
                      (tx) => `
                <tr>
                    <td class="mono">${tx.date}</td>
                    <td><strong>${esc(tx.category)}</strong><span class="sub-line">${esc(tx.description)}</span></td>
                    <td><span class="badge">${esc(tx.account)}</span></td>
                    <td class="text-right"><strong class="${tx.type === "IN" ? "text-in" : "text-out"}">${tx.type === "IN" ? "+" : "-"} ${rp(tx.amount)}</strong></td>
                </tr>`
                  )
                  .join("");
    }

    /* ======================================================================
       2. RENDER CASH IN
    ====================================================================== */
    function renderCashIn(ledger) {
        const monthVal = document.getElementById("ci-month").value;
        const catSel = document.getElementById("ci-cat");
        const prevCat = catSel.value;
        const accVal = document.getElementById("ci-acc").value;
        const query = (document.getElementById("ci-search").value || "").toLowerCase();

        const allIn = ledger.filter((t) => t.type === "IN");
        const cats = [...new Set(allIn.map((t) => t.category))].sort();
        catSel.innerHTML =
            `<option value="ALL">Semua Kategori</option>` +
            cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
        catSel.value = cats.includes(prevCat) ? prevCat : "ALL";

        const inMonth = allIn.filter((t) => !monthVal || t.date.startsWith(monthVal));
        const sMonth = Calc.summarize(inMonth);
        const wTotal = Calc.summarize(Calc.inRange(allIn, Calc.addDays(todayISO, -6), todayISO)).cashIn;

        document.getElementById("ci-month-total").textContent = rp(sMonth.cashIn);
        document.getElementById("ci-month-count").textContent = `${sMonth.inCount} transaksi masuk`;
        document.getElementById("ci-week-total").textContent = rp(wTotal);
        document.getElementById("ci-op-total").textContent = rp(sMonth.revenue);
        document.getElementById("ci-nonop-sub").textContent = `Non-Op / Modal: ${rp(sMonth.nonOpIn)}`;
        document.getElementById("ci-avg").textContent = rp(
            sMonth.inCount > 0 ? sMonth.cashIn / sMonth.inCount : 0
        );

        renderBarList(document.getElementById("ci-cat-bars"), Calc.sumByField(inMonth, "category"), "in");
        renderBarList(document.getElementById("ci-acc-bars"), Calc.sumByField(inMonth, "account"), "in");

        const filtered = [...inMonth].reverse().filter((t) => {
            const okCat = catSel.value === "ALL" || t.category === catSel.value;
            const okAcc = accVal === "ALL" || t.account === accVal;
            const okQ =
                !query ||
                t.description.toLowerCase().includes(query) ||
                t.category.toLowerCase().includes(query) ||
                (t.party || "").toLowerCase().includes(query) ||
                t.id.toLowerCase().includes(query);
            return okCat && okAcc && okQ;
        });

        const tbody = document.getElementById("ci-tbody");
        tbody.innerHTML = filtered.length === 0
            ? `<tr><td colspan="8" class="empty">Tidak ada transaksi Cash In yang cocok.</td></tr>`
            : filtered
                  .map(
                      (t) => `
                <tr>
                    <td class="mono">${t.date}</td>
                    <td class="mono">${esc(t.id)}</td>
                    <td><strong>${esc(t.category)}</strong><span class="sub-line">${esc(t.description)}${t.party ? " • " + esc(t.party) : ""}</span></td>
                    <td class="mono">${t.qty} × ${rpCompact(t.unitPrice)}</td>
                    <td>${esc(t.account)}</td>
                    <td><span class="badge ${t.group === "REVENUE" ? "badge-rev" : "badge-pri"}">${groupText(t.group)}</span></td>
                    <td class="text-right"><strong class="text-in">+ ${rp(t.amount)}</strong></td>
                    <td class="text-right no-print">
                        <div class="actions">
                            <button type="button" class="mini-btn" data-edit="${esc(t.id)}">Edit</button>
                            <button type="button" class="mini-btn del" data-del="${esc(t.id)}">Hapus</button>
                        </div>
                    </td>
                </tr>`
                  )
                  .join("");
    }

    /* ======================================================================
       3. RENDER CASH FLOW & BUKU KAS
    ====================================================================== */
    function renderCashFlow(ledger) {
        const monthVal = document.getElementById("cf-month").value;
        const typeVal = document.getElementById("cf-type").value;
        const groupVal = document.getElementById("cf-group").value;
        const accVal = document.getElementById("cf-acc").value;
        const query = (document.getElementById("cf-search").value || "").toLowerCase();

        let opening = Number(state.settings.openingBalance) || 0;
        let scoped = ledger;

        if (monthVal) {
            const before = ledger.filter((t) => t.date < `${monthVal}-01`);
            opening += Calc.summarize(before).netCashFlow;
            scoped = ledger.filter((t) => t.date.startsWith(monthVal));
        }

        const pSum = Calc.summarize(scoped);
        document.getElementById("cf-open").textContent = rp(opening);
        document.getElementById("cf-in").textContent = rp(pSum.cashIn);
        document.getElementById("cf-out").textContent = rp(pSum.cashOut);
        document.getElementById("cf-net").textContent = rp(pSum.netCashFlow);
        document.getElementById("cf-close").textContent = rp(opening + pSum.netCashFlow);

        const rows = [...scoped].reverse().filter((t) => {
            const okType = typeVal === "ALL" || t.type === typeVal;
            const okGrp = groupVal === "ALL" || t.group === groupVal;
            const okAcc = accVal === "ALL" || t.account === accVal;
            const okQ =
                !query ||
                t.description.toLowerCase().includes(query) ||
                t.category.toLowerCase().includes(query) ||
                (t.party || "").toLowerCase().includes(query) ||
                t.id.toLowerCase().includes(query);
            return okType && okGrp && okAcc && okQ;
        });

        const tbody = document.getElementById("cf-tbody");
        tbody.innerHTML = rows.length === 0
            ? `<tr><td colspan="9" class="empty">Tidak ada transaksi arus kas sesuai filter.</td></tr>`
            : rows
                  .map(
                      (t) => `
                <tr>
                    <td class="mono">${t.date}</td>
                    <td class="mono">${esc(t.id)}</td>
                    <td><span class="badge ${t.type === "IN" ? "badge-rev" : "badge-out"}">${groupText(t.group)}</span></td>
                    <td><strong>${esc(t.category)}</strong><span class="sub-line">${esc(t.description)}${t.party ? " • " + esc(t.party) : ""}</span></td>
                    <td>${esc(t.account)}</td>
                    <td class="text-right">${t.type === "IN" ? `<strong class="text-in">${rp(t.amount)}</strong>` : "-"}</td>
                    <td class="text-right">${t.type === "OUT" ? `<strong class="text-out">${rp(t.amount)}</strong>` : "-"}</td>
                    <td class="text-right"><strong>${rp(t.balanceAfter)}</strong></td>
                    <td class="text-right no-print">
                        <div class="actions">
                            <button type="button" class="mini-btn" data-edit="${esc(t.id)}">Edit</button>
                            <button type="button" class="mini-btn del" data-del="${esc(t.id)}">Hapus</button>
                        </div>
                    </td>
                </tr>`
                  )
                  .join("");
    }

    /* ======================================================================
       4. RENDER LABA MINGGUAN
    ====================================================================== */
    function renderWeekly(ledger) {
        const rep = Calc.weeklyReport(ledger, weekStartISO);
        const t = rep.totals;

        document.getElementById("wk-rolling").classList.toggle("active", weekMode === "rolling");
        document.getElementById("wk-calendar").classList.toggle("active", weekMode === "calendar");
        document.getElementById("wk-range").textContent =
            `${Calc.shortDate(rep.startISO)} – ${Calc.shortDate(rep.endISO)} (${rep.endISO.slice(0, 4)})`;

        document.getElementById("wk-rev").textContent = rp(t.revenue);
        document.getElementById("wk-rev-sub").textContent = growthText(rep.revGrowth, "minggu lalu");

        document.getElementById("wk-cost").textContent = rp(t.totalCost);
        document.getElementById("wk-cost-sub").textContent = `HPP ${rp(t.cogs)} • OPEX ${rp(t.opex)}`;

        document.getElementById("wk-gross").textContent = rp(t.grossProfit);
        document.getElementById("wk-gross-sub").textContent = `Gross Margin ${t.grossMargin.toFixed(1)}%`;

        const netEl = document.getElementById("wk-net");
        netEl.textContent = rp(t.netProfit);
        netEl.className = `kpi-value ${t.netProfit >= 0 ? "text-in" : "text-out"}`;
        document.getElementById("wk-net-sub").textContent =
            `Margin ${t.netMargin.toFixed(1)}% • ${growthText(rep.profitGrowth, "minggu lalu")}`;

        document.getElementById("wk-best").textContent =
            rep.bestDay && rep.bestDay.count > 0
                ? `${rep.bestDay.dayName}, ${rep.bestDay.shortDate} (${rp(rep.bestDay.netProfit)})`
                : "-";
        document.getElementById("wk-avg").textContent = rp(rep.avgDailyProfit);
        document.getElementById("wk-cf").textContent = rp(t.netCashFlow);

        const chart = document.getElementById("wk-chart");
        const tip = document.getElementById("wk-chart-tip");
        const maxV = Math.max(
            100000,
            ...rep.days.map((d) => Math.max(d.revenue, d.totalCost, Math.abs(d.netProfit)))
        );

        chart.innerHTML = rep.days
            .map((d, i) => {
                const hRev = Math.max(3, Math.round((d.revenue / maxV) * 148));
                const hCost = Math.max(3, Math.round((d.totalCost / maxV) * 148));
                const hProf = Math.max(3, Math.round((Math.abs(d.netProfit) / maxV) * 148));
                return `
                <div class="bar-col" data-i="${i}">
                    <div class="bar-pair">
                        <div class="b-item in" style="height:${hRev}px"></div>
                        <div class="b-item out" style="height:${hCost}px"></div>
                        <div class="b-item ${d.netProfit >= 0 ? "profit" : "loss"}" style="height:${hProf}px"></div>
                    </div>
                    <span class="bar-label">${d.dayName}<br>${d.shortDate}</span>
                </div>`;
            })
            .join("");

        chart.querySelectorAll(".bar-col").forEach((col) => {
            col.addEventListener("mouseenter", () => {
                const d = rep.days[Number(col.dataset.i)];
                tip.innerHTML = `<strong>${d.dayName}, ${d.shortDate}</strong><br>Pendapatan: ${rp(d.revenue)}<br>Biaya: ${rp(d.totalCost)}<br>Laba Bersih: ${rp(d.netProfit)}`;
                tip.classList.remove("hidden");
            });
            col.addEventListener("mouseleave", () => tip.classList.add("hidden"));
        });

        document.getElementById("wk-tbody").innerHTML = rep.days
            .map(
                (d) => `
            <tr>
                <td class="mono"><strong>${d.dayName}</strong>, ${d.date}</td>
                <td class="text-right ${d.revenue > 0 ? "text-in" : ""}">${rp(d.revenue)}</td>
                <td class="text-right">${rp(d.cogs)}</td>
                <td class="text-right">${rp(d.grossProfit)}</td>
                <td class="text-right">${rp(d.opex)}</td>
                <td class="text-right"><strong class="${d.netProfit > 0 ? "text-in" : d.netProfit < 0 ? "text-out" : ""}">${rp(d.netProfit)}</strong></td>
                <td class="text-right mono">${d.revenue > 0 ? d.netMargin.toFixed(1) + "%" : "-"}</td>
                <td class="text-right mono">${rp(d.netCashFlow)}</td>
            </tr>`
            )
            .join("");

        document.getElementById("wk-tfoot").innerHTML = `
            <tr>
                <td>TOTAL 7 HARI</td>
                <td class="text-right">${rp(t.revenue)}</td>
                <td class="text-right">${rp(t.cogs)}</td>
                <td class="text-right">${rp(t.grossProfit)}</td>
                <td class="text-right">${rp(t.opex)}</td>
                <td class="text-right ${t.netProfit >= 0 ? "text-in" : "text-out"}">${rp(t.netProfit)}</td>
                <td class="text-right">${t.netMargin.toFixed(1)}%</td>
                <td class="text-right">${rp(t.netCashFlow)}</td>
            </tr>`;
    }

    /* ======================================================================
       5. RENDER LABA BULANAN
    ====================================================================== */
    function renderMonthly(ledger) {
        document.getElementById("mo-picker").value = activeMonthKey;
        const rep = Calc.monthlyReport(ledger, activeMonthKey);
        const t = rep.totals;

        document.getElementById("mo-rev").textContent = rp(t.revenue);
        document.getElementById("mo-rev-sub").textContent = growthText(rep.revGrowth, "bulan lalu");

        document.getElementById("mo-cost").textContent = rp(t.totalCost);
        document.getElementById("mo-cost-sub").textContent = `HPP ${rp(t.cogs)} • OPEX ${rp(t.opex)}`;

        document.getElementById("mo-gross").textContent = rp(t.grossProfit);
        document.getElementById("mo-gross-sub").textContent = `Gross Margin ${t.grossMargin.toFixed(1)}%`;

        const netEl = document.getElementById("mo-net");
        netEl.textContent = rp(t.netProfit);
        netEl.className = `kpi-value ${t.netProfit >= 0 ? "text-in" : "text-out"}`;
        document.getElementById("mo-net-sub").textContent =
            `Margin ${t.netMargin.toFixed(1)}% • ${growthText(rep.profitGrowth, "bulan lalu")}`;

        document.getElementById("mo-pnl").innerHTML = `
            <div class="pnl-row"><span>Pendapatan Usaha (Cash In Operasional)</span><strong class="text-in">${rp(t.revenue)}</strong></div>
            <div class="pnl-row sub"><span>(-) HPP / Biaya Langsung</span><strong class="text-out">${rp(t.cogs)}</strong></div>
            <div class="pnl-row total"><span>(=) Laba Kotor (${t.grossMargin.toFixed(1)}%)</span><strong>${rp(t.grossProfit)}</strong></div>
            <div class="pnl-row sub"><span>(-) Beban Operasional (OPEX)</span><strong class="text-out">${rp(t.opex)}</strong></div>
            <div class="pnl-row grand"><span>(=) Laba Bersih Usaha (${t.netMargin.toFixed(1)}%)</span><strong class="${t.netProfit >= 0 ? "text-in" : "text-out"}">${rp(t.netProfit)}</strong></div>
            <div class="sep" style="margin:10px 0;"></div>
            <div class="pnl-row sub"><span>(+) Modal / Pemasukan Non-Operasional</span><strong>${rp(t.nonOpIn)}</strong></div>
            <div class="pnl-row sub"><span>(-) Prive / Pembelian Aset Non-Op</span><strong>${rp(t.nonOpOut)}</strong></div>
            <div class="pnl-row total"><span>(=) Rekonsiliasi Net Cash Flow Bulanan</span><strong>${rp(t.netCashFlow)}</strong></div>
        `;

        const mChart = document.getElementById("mo-chart");
        const maxW = Math.max(100000, ...rep.weeks.map((w) => Math.abs(w.netProfit)));
        mChart.innerHTML = rep.weeks
            .map((w) => {
                const h = Math.max(4, Math.round((Math.abs(w.netProfit) / maxW) * 88));
                return `
                <div class="bar-col" title="${w.label} (${w.rangeText}): ${rp(w.netProfit)}">
                    <span class="bar-mini-val">${rpCompact(w.netProfit)}</span>
                    <div class="bar-pair">
                        <div class="b-item ${w.netProfit >= 0 ? "in" : "loss"}" style="height:${h}px"></div>
                    </div>
                    <span class="bar-label">${w.label}</span>
                </div>`;
            })
            .join("");

        renderBarList(
            document.getElementById("mo-expense-bars"),
            [
                { name: "HPP / Biaya Langsung", amount: t.cogs },
                { name: "Beban Operasional (OPEX)", amount: t.opex },
                { name: "Non-Op (Prive / Aset)", amount: t.nonOpOut },
            ].filter((x) => x.amount > 0),
            "out"
        );

        document.getElementById("mo-tbody").innerHTML = rep.weeks
            .map(
                (w) => `
            <tr>
                <td><strong>${w.label}</strong><span class="sub-line">${w.rangeText}</span></td>
                <td class="text-right text-in">${rp(w.revenue)}</td>
                <td class="text-right">${rp(w.cogs)}</td>
                <td class="text-right">${rp(w.opex)}</td>
                <td class="text-right">${rp(w.grossProfit)}</td>
                <td class="text-right"><strong class="${w.netProfit >= 0 ? "text-in" : "text-out"}">${rp(w.netProfit)}</strong></td>
                <td class="text-right mono">${w.revenue > 0 ? w.netMargin.toFixed(1) + "%" : "-"}</td>
                <td class="text-right mono">${rp(w.nonOpNet)}</td>
                <td class="text-right"><strong>${rp(w.netCashFlow)}</strong></td>
            </tr>`
            )
            .join("");

        document.getElementById("mo-tfoot").innerHTML = `
            <tr>
                <td>TOTAL ${rep.label.toUpperCase()}</td>
                <td class="text-right">${rp(t.revenue)}</td>
                <td class="text-right">${rp(t.cogs)}</td>
                <td class="text-right">${rp(t.opex)}</td>
                <td class="text-right">${rp(t.grossProfit)}</td>
                <td class="text-right ${t.netProfit >= 0 ? "text-in" : "text-out"}">${rp(t.netProfit)}</td>
                <td class="text-right">${t.netMargin.toFixed(1)}%</td>
                <td class="text-right">${rp(t.nonOpNet)}</td>
                <td class="text-right">${rp(t.netCashFlow)}</td>
            </tr>`;
    }

    function renderAll() {
        document.getElementById("app-brand-name").textContent = state.settings.businessName || "walletku";
        document.getElementById("app-brand-sub").textContent =
            state.settings.subtitle || "Sistem Keuangan & Arus Dana";
        document.getElementById("print-biz-name").textContent = state.settings.businessName || "WalletKu";

        const ledger = Calc.withRunningBalance(state.transactions, state.settings.openingBalance);
        renderOverview(ledger);
        renderCashIn(ledger);
        renderCashFlow(ledger);
        renderWeekly(ledger);
        renderMonthly(ledger);
    }

    /* ======================================================================
       DRAWER CRUD & PENGATURAN
    ====================================================================== */
    function openDrawer(kicker, title, html) {
        document.getElementById("drawer-kicker").textContent = kicker;
        document.getElementById("drawer-title").textContent = title;
        document.getElementById("drawer-content").innerHTML = html;
        document.getElementById("drawer-overlay").classList.add("open");
    }

    function closeDrawer() {
        document.getElementById("drawer-overlay").classList.remove("open");
    }

    function catSuggestions(type, group) {
        if (type === "IN") {
            return group === "REVENUE" ? Data.CATEGORIES.REVENUE : Data.CATEGORIES.NON_OP_IN;
        }
        if (group === "COGS") return Data.CATEGORIES.COGS;
        if (group === "OPEX") return Data.CATEGORIES.OPEX;
        return Data.CATEGORIES.NON_OP_OUT;
    }

    function openTxForm(defaultType = "IN", editTx = null) {
        const isEdit = Boolean(editTx);
        const typeVal = isEdit ? editTx.type : defaultType;
        const groupVal = isEdit ? editTx.group : typeVal === "IN" ? "REVENUE" : "COGS";
        const dateVal = isEdit ? editTx.date : todayISO;
        const qtyVal = isEdit ? editTx.qty : 1;
        const priceVal = isEdit ? editTx.unitPrice : 0;

        openDrawer(
            isEdit ? `EDIT ${editTx.id}` : typeVal === "IN" ? "KAS MASUK" : "KAS KELUAR",
            isEdit ? "Ubah Transaksi" : typeVal === "IN" ? "Catat Cash In Baru" : "Catat Cash Out Baru",
            `<form id="tx-form">
                <div class="field-2">
                    <div class="field">
                        <label for="f-type">Jenis Transaksi</label>
                        <select id="f-type">
                            <option value="IN" ${typeVal === "IN" ? "selected" : ""}>Cash In (+)</option>
                            <option value="OUT" ${typeVal === "OUT" ? "selected" : ""}>Cash Out (-)</option>
                        </select>
                    </div>
                    <div class="field">
                        <label for="f-date">Tanggal</label>
                        <input id="f-date" class="input" type="date" value="${dateVal}" required>
                    </div>
                </div>

                <div class="field">
                    <label for="f-group">Kelompok Akun</label>
                    <select id="f-group"></select>
                </div>

                <div class="field">
                    <label for="f-cat">Kategori (pilih atau ketik baru)</label>
                    <input id="f-cat" class="input" list="f-cat-list" value="${isEdit ? esc(editTx.category) : ""}" placeholder="Misal: Penjualan Produk" required>
                    <datalist id="f-cat-list"></datalist>
                </div>

                <div class="field">
                    <label for="f-desc">Keterangan</label>
                    <input id="f-desc" class="input" value="${isEdit ? esc(editTx.description) : ""}" placeholder="Detail transaksi" required>
                </div>

                <div class="field-2">
                    <div class="field">
                        <label for="f-party">Pelanggan / Supplier</label>
                        <input id="f-party" class="input" value="${isEdit ? esc(editTx.party || "") : ""}" placeholder="Opsional">
                    </div>
                    <div class="field">
                        <label for="f-acc">Akun Kas</label>
                        <select id="f-acc">
                            ${Data.ACCOUNTS.map((a) => `<option value="${a}" ${(isEdit ? editTx.account : "Rekening Bank") === a ? "selected" : ""}>${a}</option>`).join("")}
                        </select>
                    </div>
                </div>

                <div class="field-2">
                    <div class="field">
                        <label for="f-qty">Qty / Jumlah</label>
                        <input id="f-qty" class="input" type="number" step="0.01" min="0.01" value="${qtyVal}" required>
                    </div>
                    <div class="field">
                        <label for="f-price">Harga Satuan (Rp)</label>
                        <input id="f-price" class="input" type="number" min="0" value="${priceVal}" required>
                    </div>
                </div>

                <div class="total-box">
                    <span>Total Nominal</span>
                    <strong id="f-total">${rp(qtyVal * priceVal)}</strong>
                </div>

                <button type="submit" class="btn btn-primary btn-block">
                    ${isEdit ? "Simpan Perubahan" : "Simpan Transaksi"}
                </button>
            </form>`
        );

        const typeEl = document.getElementById("f-type");
        const groupEl = document.getElementById("f-group");
        const catEl = document.getElementById("f-cat");
        const listEl = document.getElementById("f-cat-list");
        const qtyEl = document.getElementById("f-qty");
        const priceEl = document.getElementById("f-price");
        const totalEl = document.getElementById("f-total");

        function syncGroups(targetGrp) {
            if (typeEl.value === "IN") {
                groupEl.innerHTML = `
                    <option value="REVENUE">Pendapatan Usaha (Masuk Laba Rugi)</option>
                    <option value="NON_OP">Non-Operasional (Modal / Piutang)</option>`;
            } else {
                groupEl.innerHTML = `
                    <option value="COGS">HPP / Biaya Langsung (Potong Laba Kotor)</option>
                    <option value="OPEX">Operasional / OPEX (Potong Laba Bersih)</option>
                    <option value="NON_OP">Non-Operasional (Prive / Aset / Hutang)</option>`;
            }
            if (targetGrp) groupEl.value = targetGrp;
            syncCats();
        }

        function syncCats() {
            const list = catSuggestions(typeEl.value, groupEl.value);
            listEl.innerHTML = list.map((c) => `<option value="${esc(c)}">`).join("");
        }

        function syncTotal() {
            totalEl.textContent = rp((Number(qtyEl.value) || 0) * (Number(priceEl.value) || 0));
        }

        typeEl.addEventListener("change", () => {
            syncGroups();
            if (!isEdit) catEl.value = "";
        });
        groupEl.addEventListener("change", syncCats);
        qtyEl.addEventListener("input", syncTotal);
        priceEl.addEventListener("input", syncTotal);
        syncGroups(groupVal);
        syncTotal();

        document.getElementById("tx-form").addEventListener("submit", (e) => {
            e.preventDefault();
            const qty = Math.max(0.01, Number(qtyEl.value) || 0);
            const unitPrice = Math.max(0, Number(priceEl.value) || 0);
            const amount = Math.round(qty * unitPrice);

            if (amount <= 0) {
                toast("Total nominal harus lebih besar dari Rp 0.");
                return;
            }

            const payload = {
                id: isEdit ? editTx.id : Data.makeId(),
                date: document.getElementById("f-date").value,
                createdAt: isEdit ? editTx.createdAt : Date.now(),
                type: typeEl.value,
                group: groupEl.value,
                category: catEl.value.trim(),
                description: document.getElementById("f-desc").value.trim(),
                party: document.getElementById("f-party").value.trim(),
                account: document.getElementById("f-acc").value,
                qty,
                unitPrice,
                amount,
            };

            if (isEdit) {
                const idx = state.transactions.findIndex((x) => x.id === editTx.id);
                if (idx >= 0) state.transactions[idx] = payload;
                toast(`Transaksi ${payload.id} diperbarui.`);
            } else {
                state.transactions.push(payload);
                toast(`${payload.type === "IN" ? "Cash In" : "Cash Out"} berhasil dicatat.`);
            }

            Data.saveState(state);
            closeDrawer();
            renderAll();
        });
    }

    function openSettings() {
        openDrawer(
            "KONFIGURASI",
            "Pengaturan & Cadangan Data",
            `<form id="set-form" class="set-box">
                <h4>Profil & Saldo Awal</h4>
                <p>Saldo awal menjadi titik mulai kalkulasi saldo berjalan di Buku Kas.</p>
                <div class="field">
                    <label for="s-name">Nama Aplikasi / Usaha</label>
                    <input id="s-name" class="input" value="${esc(state.settings.businessName)}" required>
                </div>
                <div class="field">
                    <label for="s-sub">Deskripsi Singkat</label>
                    <input id="s-sub" class="input" value="${esc(state.settings.subtitle)}">
                </div>
                <div class="field">
                    <label for="s-open">Saldo Awal Kas (Rp)</label>
                    <input id="s-open" class="input" type="number" value="${Number(state.settings.openingBalance) || 0}" required>
                </div>
                <button type="submit" class="btn btn-primary btn-block btn-sm">Simpan Pengaturan</button>
            </form>

            <div class="set-box">
                <h4>Backup & Restore (JSON)</h4>
                <p>Unduh salinan data agar aman saat berganti browser atau perangkat.</p>
                <div class="set-btns">
                    <button type="button" id="s-backup" class="btn btn-outline btn-sm">Unduh Backup JSON</button>
                    <label class="btn btn-ghost btn-sm" style="cursor:pointer;">
                        Import Backup JSON
                        <input type="file" id="s-restore" accept="application/json" style="display:none;">
                    </label>
                </div>
            </div>

            <div class="set-box">
                <h4>Data Demo / Kosongkan</h4>
                <p>Muat ulang contoh data 40 hari atau mulai dari buku kas kosong.</p>
                <div class="set-btns">
                    <button type="button" id="s-demo" class="btn btn-outline btn-sm">Muat Data Contoh</button>
                    <button type="button" id="s-clear" class="btn btn-danger btn-sm">Hapus Semua Data</button>
                </div>
            </div>`
        );

        document.getElementById("set-form").addEventListener("submit", (e) => {
            e.preventDefault();
            state.settings = {
                businessName: document.getElementById("s-name").value.trim() || "WalletKu",
                subtitle: document.getElementById("s-sub").value.trim(),
                openingBalance: Number(document.getElementById("s-open").value) || 0,
            };
            Data.saveState(state);
            closeDrawer();
            renderAll();
            toast("Pengaturan berhasil disimpan.");
        });

        document.getElementById("s-backup").addEventListener("click", () => {
            Data.exportJSON(state);
            toast("Backup JSON diunduh.");
        });

        document.getElementById("s-restore").addEventListener("change", (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                try {
                    const obj = JSON.parse(String(reader.result));
                    if (!obj || !Array.isArray(obj.transactions)) throw new Error();
                    state = obj;
                    Data.saveState(state);
                    closeDrawer();
                    renderAll();
                    toast("Backup JSON dipulihkan.");
                } catch (err) {
                    toast("File JSON tidak valid.");
                }
            };
            reader.readAsText(file);
        });

        document.getElementById("s-demo").addEventListener("click", () => {
            closeDrawer();
            askConfirm("Timpa data saat ini dengan data contoh 40 hari?", () => {
                state = Data.resetDemo();
                renderAll();
                toast("Data contoh dimuat ulang.");
            });
        });

        document.getElementById("s-clear").addEventListener("click", () => {
            closeDrawer();
            askConfirm("Hapus semua transaksi dan mulai pencatatan dari Rp 0?", () => {
                state = Data.clearAll(state.settings);
                renderAll();
                toast("Semua transaksi dihapus.");
            });
        });
    }

    /* ======================================================================
       EVENT LISTENER & STARTUP
    ====================================================================== */
    function bindEvents() {
        document.querySelectorAll(".nav-tab").forEach((t) => {
            t.addEventListener("click", () => switchTab(t.dataset.tab));
        });
        window.addEventListener("resize", () => {
            moveNavIndicator(document.querySelector(".nav-tab.active"));
        });

        document.getElementById("ov-go-cashflow").addEventListener("click", () => switchTab("cashflow"));
        document.getElementById("btn-theme-toggle").addEventListener("click", () => {
            const curr = document.documentElement.getAttribute("data-theme");
            applyTheme(curr === "dark" ? "light" : "dark");
        });

        document.getElementById("btn-top-in").addEventListener("click", () => openTxForm("IN"));
        document.getElementById("btn-top-out").addEventListener("click", () => openTxForm("OUT"));
        document.getElementById("btn-ci-add").addEventListener("click", () => openTxForm("IN"));
        document.getElementById("btn-cf-in").addEventListener("click", () => openTxForm("IN"));
        document.getElementById("btn-cf-out").addEventListener("click", () => openTxForm("OUT"));
        document.getElementById("btn-settings").addEventListener("click", openSettings);

        document.getElementById("drawer-close").addEventListener("click", closeDrawer);
        document.getElementById("drawer-overlay").addEventListener("click", (e) => {
            if (e.target.id === "drawer-overlay") closeDrawer();
        });

        document.getElementById("confirm-cancel").addEventListener("click", closeConfirm);
        document.getElementById("confirm-yes").addEventListener("click", () => {
            if (confirmAction) confirmAction();
            closeConfirm();
        });

        document.addEventListener("click", (e) => {
            const editBtn = e.target.closest("[data-edit]");
            if (editBtn) {
                const tx = state.transactions.find((x) => x.id === editBtn.dataset.edit);
                if (tx) openTxForm(tx.type, tx);
                return;
            }
            const delBtn = e.target.closest("[data-del]");
            if (delBtn) {
                const id = delBtn.dataset.del;
                askConfirm(`Hapus transaksi ${id}? Saldo berjalan akan dihitung ulang.`, () => {
                    state.transactions = state.transactions.filter((x) => x.id !== id);
                    Data.saveState(state);
                    renderAll();
                    toast(`Transaksi ${id} dihapus.`);
                });
            }
        });

        // Export CSV & Print
        document.getElementById("btn-export-all").addEventListener("click", () => {
            const ledger = Calc.withRunningBalance(state.transactions, state.settings.openingBalance);
            Data.exportCSV(ledger, `_semua_${todayISO}.csv`);
            toast("CSV seluruh transaksi diunduh.");
        });

        document.getElementById("wk-csv").addEventListener("click", () => {
            const ledger = Calc.withRunningBalance(state.transactions, state.settings.openingBalance);
            const endISO = Calc.addDays(weekStartISO, 6);
            Data.exportCSV(
                Calc.inRange(ledger, weekStartISO, endISO),
                `walletku_mingguan_${weekStartISO}_sd_${endISO}.csv`
            );
            toast("CSV mingguan diunduh.");
        });

        document.getElementById("mo-csv").addEventListener("click", () => {
            const ledger = Calc.withRunningBalance(state.transactions, state.settings.openingBalance);
            const { startISO, endISO } = Calc.monthBounds(activeMonthKey);
            Data.exportCSV(
                Calc.inRange(ledger, startISO, endISO),
                `walletku_bulanan_${activeMonthKey}.csv`
            );
            toast(`CSV ${activeMonthKey} diunduh.`);
        });

        document.getElementById("btn-print").addEventListener("click", () => {
            const activeTab = document.querySelector(".nav-tab.active");
            document.getElementById("print-report-name").textContent =
                `Laporan ${activeTab ? activeTab.textContent : "Keuangan"}`;
            document.getElementById("print-timestamp").textContent = new Date().toLocaleString("id-ID");
            window.print();
        });

        // Filter
        ["ci-search", "ci-month", "ci-cat", "ci-acc", "cf-search", "cf-month", "cf-type", "cf-group", "cf-acc"].forEach(
            (id) => {
                const el = document.getElementById(id);
                el.addEventListener("input", renderAll);
                el.addEventListener("change", renderAll);
            }
        );

        // Navigasi Mingguan
        document.getElementById("wk-rolling").addEventListener("click", () => {
            weekMode = "rolling";
            weekStartISO = Calc.addDays(todayISO, -6);
            renderAll();
        });
        document.getElementById("wk-calendar").addEventListener("click", () => {
            weekMode = "calendar";
            weekStartISO = Calc.mondayOf(todayISO);
            renderAll();
        });
        document.getElementById("wk-prev").addEventListener("click", () => {
            weekStartISO = Calc.addDays(weekStartISO, -7);
            renderAll();
        });
        document.getElementById("wk-next").addEventListener("click", () => {
            weekStartISO = Calc.addDays(weekStartISO, 7);
            renderAll();
        });
        document.getElementById("wk-now").addEventListener("click", () => {
            weekStartISO = weekMode === "calendar" ? Calc.mondayOf(todayISO) : Calc.addDays(todayISO, -6);
            renderAll();
        });

        // Navigasi Bulanan
        document.getElementById("mo-picker").addEventListener("change", (e) => {
            if (e.target.value) {
                activeMonthKey = e.target.value;
                renderAll();
            }
        });
        document.getElementById("mo-prev").addEventListener("click", () => {
            activeMonthKey = Calc.shiftMonth(activeMonthKey, -1);
            renderAll();
        });
        document.getElementById("mo-next").addEventListener("click", () => {
            activeMonthKey = Calc.shiftMonth(activeMonthKey, 1);
            renderAll();
        });
        document.getElementById("mo-now").addEventListener("click", () => {
            activeMonthKey = thisMonthKey;
            renderAll();
        });

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                closeDrawer();
                closeConfirm();
            }
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        applyTheme(Data.loadTheme());
        document.getElementById("ci-month").value = thisMonthKey;
        document.getElementById("cf-month").value = thisMonthKey;
        bindEvents();
        renderAll();
        moveNavIndicator(document.querySelector(".nav-tab.active"));
    });
})();