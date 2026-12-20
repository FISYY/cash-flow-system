
(function (global) {
    "use strict";

    const STORAGE_KEY = "walletku_finance_v1";
    const THEME_KEY = "walletku_theme_v1";

    const ACCOUNTS = ["Kas Tunai", "Rekening Bank", "QRIS / E-Wallet"];

    const CATEGORIES = {
        REVENUE: [
            "Penjualan Produk",
            "Pendapatan Jasa / Layanan",
            "Penjualan Grosir",
            "Komisi & Fee",
            "Pendapatan Usaha Lainnya",
        ],
        COGS: [
            "Pembelian Stok Barang",
            "Bahan Baku Produksi",
            "Biaya Kemasan & Packing",
            "Upah Produksi Langsung",
        ],
        OPEX: [
            "Gaji & Tunjangan",
            "Sewa Tempat",
            "Listrik, Air & Internet",
            "Transportasi & Pengiriman",
            "Pemasaran & Iklan",
            "Perawatan & Perlengkapan",
            "Biaya Admin Bank / Platform",
        ],
        NON_OP_IN: [
            "Modal Awal / Tambahan",
            "Pelunasan Piutang",
            "Pinjaman Masuk",
            "Penerimaan Non-Usaha",
        ],
        NON_OP_OUT: [
            "Prive (Penarikan Pemilik)",
            "Pembelian Aset / Peralatan",
            "Pembayaran Cicilan / Hutang",
        ],
    };

    function toISODate(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, "0");
        const d = String(dateObj.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    }

    function daysAgo(n) {
        const d = new Date();
        d.setHours(12, 0, 0, 0);
        d.setDate(d.getDate() - n);
        return toISODate(d);
    }

    function makeId() {
        const code = Math.random().toString(36).slice(2, 6).toUpperCase();
        return `KF-${Date.now().toString().slice(-4)}${code}`;
    }

    function createSeedState() {
        // Contoh transaksi bisnis umum 40 hari terakhir (dinamis mengikuti tanggal hari ini)
        const sample = [
            // Periode bulan sebelumnya / awal
            { d: 39, type: "IN", group: "NON_OP", cat: "Modal Awal / Tambahan", desc: "Tambahan modal kerja usaha", party: "Pemilik", acc: "Rekening Bank", qty: 1, price: 10000000 },
            { d: 37, type: "OUT", group: "COGS", cat: "Pembelian Stok Barang", desc: "Belanja stok awal batch #1", party: "Supplier Utama", acc: "Rekening Bank", qty: 1, price: 4200000 },
            { d: 35, type: "IN", group: "REVENUE", cat: "Penjualan Produk", desc: "Penjualan paket reguler", party: "Pelanggan A", acc: "QRIS / E-Wallet", qty: 24, price: 145000 },
            { d: 32, type: "IN", group: "REVENUE", cat: "Pendapatan Jasa / Layanan", desc: "Pengerjaan proyek instalasi", party: "Klien Kantor", acc: "Rekening Bank", qty: 1, price: 2900000 },
            { d: 30, type: "OUT", group: "OPEX", cat: "Sewa Tempat", desc: "Sewa ruang kerja bulanan", party: "Pengelola Gedung", acc: "Rekening Bank", qty: 1, price: 1200000 },
            { d: 28, type: "OUT", group: "OPEX", cat: "Listrik, Air & Internet", desc: "Tagihan utilitas & Wi-Fi", party: "PLN / ISP", acc: "QRIS / E-Wallet", qty: 1, price: 420000 },
            { d: 25, type: "IN", group: "REVENUE", cat: "Penjualan Grosir", desc: "Pesanan pembelian massal", party: "Mitra Toko", acc: "Rekening Bank", qty: 15, price: 185000 },

            // Periode awal s/d pertengahan bulan berjalan
            { d: 19, type: "OUT", group: "COGS", cat: "Bahan Baku Produksi", desc: "Pembelian bahan baku batch #2", party: "Distributor B", acc: "Rekening Bank", qty: 1, price: 2750000 },
            { d: 17, type: "IN", group: "REVENUE", cat: "Penjualan Produk", desc: "Order mingguan retail", party: "Pelanggan Toko", acc: "QRIS / E-Wallet", qty: 18, price: 150000 },
            { d: 15, type: "IN", group: "REVENUE", cat: "Pendapatan Jasa / Layanan", desc: "Jasa pemeliharaan & konsultasi", party: "CV Maju", acc: "Rekening Bank", qty: 1, price: 2150000 },
            { d: 14, type: "OUT", group: "OPEX", cat: "Pemasaran & Iklan", desc: "Kampanye iklan media sosial", party: "Platform Ads", acc: "QRIS / E-Wallet", qty: 1, price: 450000 },
            { d: 12, type: "OUT", group: "COGS", cat: "Biaya Kemasan & Packing", desc: "Beli kardus, bubble wrap & lakban", party: "Toko Kemasan", acc: "Kas Tunai", qty: 1, price: 320000 },
            { d: 11, type: "IN", group: "REVENUE", cat: "Penjualan Grosir", desc: "Pembelian ulang distributor", party: "Toko Sejahtera", acc: "Rekening Bank", qty: 12, price: 190000 },
            { d: 10, type: "OUT", group: "OPEX", cat: "Gaji & Tunjangan", desc: "Honor staf paruh waktu", party: "Tim Operasional", acc: "Kas Tunai", qty: 1, price: 900000 },
            { d: 8, type: "OUT", group: "NON_OP", cat: "Pembelian Aset / Peralatan", desc: "Rak display & timbangan digital", party: "Toko Elektronik", acc: "Rekening Bank", qty: 1, price: 750000 },

            // Periode 7 hari terakhir (rincian mingguan penuh)
            { d: 6, type: "OUT", group: "COGS", cat: "Pembelian Stok Barang", desc: "Restok barang cepat laku", party: "Supplier Utama", acc: "Rekening Bank", qty: 1, price: 1650000 },
            { d: 6, type: "IN", group: "REVENUE", cat: "Penjualan Produk", desc: "Rekap penjualan hari pertama", party: "Pelanggan Umum", acc: "QRIS / E-Wallet", qty: 9, price: 155000 },
            { d: 5, type: "IN", group: "REVENUE", cat: "Pendapatan Jasa / Layanan", desc: "Layanan perbaikan & setup", party: "Klien Pribadi", acc: "Kas Tunai", qty: 1, price: 950000 },
            { d: 5, type: "OUT", group: "OPEX", cat: "Transportasi & Pengiriman", desc: "BBM & ongkir kurir lokal", party: "SPBU / Kurir", acc: "Kas Tunai", qty: 1, price: 110000 },
            { d: 4, type: "IN", group: "REVENUE", cat: "Penjualan Grosir", desc: "Order grosir mitra reseller", party: "Reseller Barat", acc: "Rekening Bank", qty: 8, price: 185000 },
            { d: 4, type: "OUT", group: "COGS", cat: "Biaya Kemasan & Packing", desc: "Kantong & label pengiriman", party: "Percetakan", acc: "QRIS / E-Wallet", qty: 1, price: 140000 },
            { d: 3, type: "IN", group: "REVENUE", cat: "Penjualan Produk", desc: "Penjualan marketplace & langsung", party: "Pelanggan Online", acc: "QRIS / E-Wallet", qty: 11, price: 150000 },
            { d: 3, type: "OUT", group: "OPEX", cat: "Pemasaran & Iklan", desc: "Boost promosi produk unggulan", party: "Platform Ads", acc: "QRIS / E-Wallet", qty: 1, price: 200000 },
            { d: 2, type: "IN", group: "REVENUE", cat: "Penjualan Produk", desc: "Transaksi akhir pekan", party: "Pelanggan Toko", acc: "Kas Tunai", qty: 10, price: 160000 },
            { d: 2, type: "OUT", group: "OPEX", cat: "Perawatan & Perlengkapan", desc: "ATK & keperluan kantor", party: "Toko Buku", acc: "Kas Tunai", qty: 1, price: 95000 },
            { d: 1, type: "IN", group: "REVENUE", cat: "Komisi & Fee", desc: "Komisi kemitraan bulan ini", party: "Partner Bisnis", acc: "Rekening Bank", qty: 1, price: 680000 },
            { d: 1, type: "OUT", group: "NON_OP", cat: "Prive (Penarikan Pemilik)", desc: "Penarikan dana pribadi", party: "Pemilik", acc: "Rekening Bank", qty: 1, price: 500000 },
            { d: 0, type: "IN", group: "REVENUE", cat: "Penjualan Produk", desc: "Penjualan harian masuk hari ini", party: "Pelanggan Umum", acc: "QRIS / E-Wallet", qty: 7, price: 155000 },
            { d: 0, type: "OUT", group: "OPEX", cat: "Transportasi & Pengiriman", desc: "Pengantaran pesanan hari ini", party: "Kurir Instan", acc: "Kas Tunai", qty: 1, price: 65000 },
        ];

        return {
            settings: {
                businessName: "WalletKu",
                subtitle: "Sistem Keuangan & Arus Dana",
                openingBalance: 5000000,
            },
            transactions: sample.map((row, idx) => ({
                id: `WK-${2001 + idx}`,
                date: daysAgo(row.d),
                createdAt: Date.now() - row.d * 86400000 + idx * 1000,
                type: row.type,
                group: row.group,
                category: row.cat,
                description: row.desc,
                party: row.party,
                account: row.acc,
                qty: row.qty,
                unitPrice: row.price,
                amount: row.qty * row.price,
            })),
        };
    }

    function loadState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                const seed = createSeedState();
                saveState(seed);
                return seed;
            }
            const parsed = JSON.parse(raw);
            if (!parsed || !Array.isArray(parsed.transactions)) throw new Error("Corrupt");
            return parsed;
        } catch (err) {
            const seed = createSeedState();
            saveState(seed);
            return seed;
        }
    }

    function saveState(state) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    function loadTheme() {
        return localStorage.getItem(THEME_KEY) || "light";
    }

    function saveTheme(theme) {
        localStorage.setItem(THEME_KEY, theme);
    }

    function resetDemo() {
        const seed = createSeedState();
        saveState(seed);
        return seed;
    }

    function clearAll(currentSettings) {
        const empty = {
            settings: currentSettings || {
                businessName: "WalletKu",
                subtitle: "Sistem Keuangan & Arus Dana",
                openingBalance: 0,
            },
            transactions: [],
        };
        saveState(empty);
        return empty;
    }

    function csvCell(val) {
        const str = String(val ?? "");
        return /[,"\n\r;]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    }

    function triggerDownload(name, content, mime) {
        const blob = new Blob([content], { type: mime });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 400);
    }

    function exportCSV(transactions, filename) {
        const head = [
            "Kode",
            "Tanggal",
            "Jenis",
            "Kelompok",
            "Kategori",
            "Keterangan",
            "Pihak/Kontak",
            "Akun Kas",
            "Qty",
            "Harga Satuan",
            "Kas Masuk",
            "Kas Keluar",
            "Saldo Berjalan",
        ];
        const rows = [head.join(",")];
        transactions.forEach((tx) => {
            rows.push(
                [
                    tx.id,
                    tx.date,
                    tx.type === "IN" ? "CASH IN" : "CASH OUT",
                    tx.group,
                    tx.category,
                    tx.description,
                    tx.party || "",
                    tx.account,
                    tx.qty,
                    tx.unitPrice,
                    tx.type === "IN" ? tx.amount : 0,
                    tx.type === "OUT" ? tx.amount : 0,
                    tx.balanceAfter ?? "",
                ]
                    .map(csvCell)
                    .join(",")
            );
        });
        triggerDownload(filename, "\uFEFF" + rows.join("\r\n"), "text/csv;charset=utf-8;");
    }

    function exportJSON(state) {
        triggerDownload(
            `walletku_backup_${toISODate(new Date())}.json`,
            JSON.stringify(state, null, 2),
            "application/json;charset=utf-8;"
        );
    }

    global.KasData = {
        ACCOUNTS,
        CATEGORIES,
        toISODate,
        makeId,
        loadState,
        saveState,
        loadTheme,
        saveTheme,
        resetDemo,
        clearAll,
        exportCSV,
        exportJSON,
    };
})(window);