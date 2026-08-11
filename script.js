/* =========================================================
   SALES DASHBOARD - FINAL SCRIPT
   ========================================================= */

const SUPABASE_URL =
    "https://hfuahocgnmatywljlfwh.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_n-WwETOG7_pn70QbKKKrPg_wlQ5kv8D";


/* =========================================================
   STATE
   ========================================================= */

const state = {
    orders: [],
    products: [],
    destinations: [],
    users: [],
    filtered: [],

    charts: {
        daily: null,
        monthly: null,
        products: null,
        destinations: null,
        reps: null
    },

    loading: false
};


/* =========================================================
   SHORTCUT
   ========================================================= */

const $ = (id) => document.getElementById(id);


/* =========================================================
   SAFE HELPERS
   ========================================================= */

function text(value) {
    return String(value ?? "");
}

function number(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
}

function money(value) {
    return "₹" + number(value).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function escapeHTML(value) {
    return text(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function truncate(value, length = 35) {
    const raw = text(value);

    if (raw.length <= length) {
        return escapeHTML(raw);
    }

    return escapeHTML(raw.substring(0, length)) + "...";
}


/* =========================================================
   DATE FUNCTIONS
   ========================================================= */

function localDateISO(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function normalizeDate(value) {

    if (!value) return "";

    const str = text(value).trim();

    // YYYY-MM-DD
    const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})/);

    if (iso) {
        return `${iso[1]}-${iso[2]}-${iso[3]}`;
    }

    // DD-MM-YYYY
    const dmy = str.match(/^(\d{2})-(\d{2})-(\d{4})/);

    if (dmy) {
        return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
    }

    // DD/MM/YYYY
    const slash = str.match(/^(\d{2})\/(\d{2})\/(\d{4})/);

    if (slash) {
        return `${slash[3]}-${slash[2]}-${slash[1]}`;
    }

    const date = new Date(str);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return localDateISO(date);
}

function addDays(dateString, days) {

    const parts = dateString.split("-");

    const date = new Date(
        Number(parts[0]),
        Number(parts[1]) - 1,
        Number(parts[2])
    );

    date.setDate(date.getDate() + days);

    return localDateISO(date);
}


/* =========================================================
   TOAST
   ========================================================= */

function showToast(message) {

    const toast = $("toast");

    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(window.toastTimer);

    window.toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}


/* =========================================================
   CONNECTION STATUS
   ========================================================= */

function connectionStatus(success, message) {

    const element = $("connectionStatus");

    if (element) {
        element.textContent = message;
    }

    const dot = $("connectionDot");

    if (dot) {
        dot.style.background =
            success ? "#73e6a8" : "#ff7f8a";
    }
}


/* =========================================================
   SUPABASE URL
   ========================================================= */

function baseURL() {

    return SUPABASE_URL
        .replace("/rest/v1/", "")
        .replace("/rest/v1", "")
        .replace(/\/$/, "");
}


/* =========================================================
   SUPABASE FETCH
   ========================================================= */

async function fetchPage(
    table,
    start,
    end
) {

    const url =
        `${baseURL()}/rest/v1/${table}?select=*`;

    const response = await fetch(url, {

        method: "GET",

        headers: {
            "apikey": SUPABASE_KEY,
            "Authorization": `Bearer ${SUPABASE_KEY}`,
            "Content-Type": "application/json",
            "Range": `${start}-${end}`,
            "Prefer": "count=exact"
        }
    });

    if (!response.ok) {

        const errorText =
            await response.text();

        throw new Error(
            `${table}: ${response.status} ${errorText}`
        );
    }

    return {
        data: await response.json(),
        range: response.headers.get("Content-Range")
    };
}


/* =========================================================
   FETCH ALL RECORDS
   Handles Supabase 1000 row limit.
   ========================================================= */

async function fetchAll(table) {

    const pageSize = 1000;

    let start = 0;

    const result = [];

    while (true) {

        const page =
            await fetchPage(
                table,
                start,
                start + pageSize - 1
            );

        const rows = page.data || [];

        result.push(...rows);

        if (rows.length < pageSize) {
            break;
        }

        const match =
            page.range?.match(/\/(\d+)$/);

        if (
            match &&
            result.length >= Number(match[1])
        ) {
            break;
        }

        start += pageSize;
    }

    return result;
}


/* =========================================================
   NORMALIZE PRODUCTS
   ========================================================= */

function normalizeProduct(row) {

    return {

        id: text(
            row.prod_id ??
            row.product_id ??
            row.id
        ),

        name:
            row.productName ??
            row.product_name ??
            row.name ??
            `Product ${row.prod_id ?? ""}`,

        raw: row
    };
}


/* =========================================================
   NORMALIZE DESTINATIONS
   ========================================================= */

function normalizeDestination(row) {

    return {

        id: text(
            row.destination_id ??
            row.dest_id ??
            row.id
        ),

        name:
            row.destination_name ??
            row.destinationName ??
            row.name ??
            row.destination_id ??
            row.id,

        raw: row
    };
}


/* =========================================================
   NORMALIZE USERS
   ========================================================= */

function normalizeUser(row) {

    return {

        id: text(
            row.user_id ??
            row.id
        ),

        name:
            row.name ??
            row.full_name ??
            row.username ??
            `User ${row.user_id ?? row.id}`,

        role:
            row.user_role ??
            row.role ??
            "",

        raw: row
    };
}


/* =========================================================
   NORMALIZE ORDERS
   ========================================================= */

function normalizeOrder(row) {

    return {

        orderNo:
            text(
                row.order_no ??
                row.order_id ??
                row.id
            ),

        userId:
            text(
                row.user_id ??
                row.customer_id ??
                ""
            ),

        productId:
            text(
                row.product_id ??
                row.prod_id ??
                ""
            ),

        destinationId:
            text(
                row.destination_id ??
                row.dest_id ??
                ""
            ),

        repId:
            text(
                row.created_by ??
                row.created_by_id ??
                row.sales_rep_id ??
                row.sales_rep ??
                row.rep_id ??
                ""
            ),

        amount:
            number(
                row.amount ??
                row.total_amount ??
                row.total ??
                row.sales_amount
            ),

        date:
            normalizeDate(
                row.order_date_time ??
                row.order_date ??
                row.created_at ??
                row.date
            ),

        raw: row
    };
}


/* =========================================================
   BUILD RELATIONSHIPS
   ========================================================= */

function buildOrders() {

    const productMap =
        new Map(
            state.products.map(
                product => [
                    product.id,
                    product
                ]
            )
        );

    const destinationMap =
        new Map(
            state.destinations.map(
                destination => [
                    destination.id,
                    destination
                ]
            )
        );

    const userMap =
        new Map(
            state.users.map(
                user => [
                    user.id,
                    user
                ]
            )
        );


    state.orders =
        state.orders.map(order => {

            const product =
                productMap.get(
                    order.productId
                );

            const destination =
                destinationMap.get(
                    order.destinationId
                );

            const rep =
                userMap.get(
                    order.repId
                );

            const customer =
                userMap.get(
                    order.userId
                );


            return {

                ...order,

                productName:
                    product?.name ||
                    `Product ${order.productId}`,

                destinationName:
                    destination?.name ||
                    "Unknown",

                repName:
                    rep?.name ||
                    `Rep ${order.repId || "Unknown"}`,

                customerName:
                    customer?.name ||
                    `Customer ${order.userId || "Unknown"}`
            };
        });
}


/* =========================================================
   LOAD DATA
   ========================================================= */

async function loadData() {

    if (state.loading) return;

    state.loading = true;

    showLoading();

    connectionStatus(
        true,
        "Connecting..."
    );

    try {

        const [
            orders,
            products,
            destinations,
            users
        ] = await Promise.all([

            fetchAll("orders"),

            fetchAll("products"),

            fetchAll("destinations"),

            fetchAll("users")
        ]);


        state.orders =
            orders
                .map(normalizeOrder)
                .filter(order => order.date);


        state.products =
            products.map(
                normalizeProduct
            );


        state.destinations =
            destinations.map(
                normalizeDestination
            );


        state.users =
            users.map(
                normalizeUser
            );


        buildOrders();

        populateFilters();

        setupDateRange();

        state.filtered =
            [...state.orders];


        connectionStatus(
            true,
            "Connected"
        );


        renderEverything();


        showToast(
            `${state.orders.length} orders loaded`
        );

    }
    catch (error) {

        console.error(
            "Dashboard error:",
            error
        );

        connectionStatus(
            false,
            "Connection Error"
        );

        showError(
            error.message
        );

    }
    finally {

        state.loading = false;
    }
}


/* =========================================================
   LOADING UI
   ========================================================= */

function showLoading() {

    const grid =
        $("kpiGrid");

    if (!grid) return;

    grid.innerHTML = Array.from(
        { length: 8 },
        () => `
            <div class="kpi-card">
                <div class="kpi-label">
                    Loading...
                </div>

                <div class="kpi-value">
                    —
                </div>

                <div class="kpi-note">
                    Loading data
                </div>
            </div>
        `
    ).join("");
}


/* =========================================================
   ERROR UI
   ========================================================= */

function showError(message) {

    const grid =
        $("kpiGrid");

    if (grid) {

        grid.innerHTML = `
            <div class="card"
                 style="
                    grid-column:1/-1;
                    padding:25px;
                    color:#ff9aa5;
                 ">

                <h3>
                    Unable to load dashboard
                </h3>

                <p>
                    ${escapeHTML(message)}
                </p>

            </div>
        `;
    }
}


/* =========================================================
   FILTER OPTIONS
   ========================================================= */

function populateFilters() {

    const productFilter =
        $("productFilter");

    const destinationFilter =
        $("destinationFilter");

    const repFilter =
        $("repFilter");


    if (productFilter) {

        productFilter.innerHTML =
            `<option value="">
                All Products
            </option>` +

            state.products
                .sort(
                    (a, b) =>
                        text(a.name)
                            .localeCompare(
                                text(b.name)
                            )
                )
                .map(product => `
                    <option value="${escapeHTML(product.id)}">
                        ${escapeHTML(product.name)}
                    </option>
                `)
                .join("");
    }


    if (destinationFilter) {

        destinationFilter.innerHTML =
            `<option value="">
                All Destinations
            </option>` +

            state.destinations
                .sort(
                    (a, b) =>
                        text(a.name)
                            .localeCompare(
                                text(b.name)
                            )
                )
                .map(destination => `
                    <option value="${escapeHTML(destination.id)}">
                        ${escapeHTML(destination.name)}
                    </option>
                `)
                .join("");
    }


    if (repFilter) {

        const reps = new Map();

        state.orders.forEach(order => {

            if (!order.repId) return;

            reps.set(
                order.repId,
                order.repName
            );
        });


        repFilter.innerHTML =
            `<option value="">
                All Representatives
            </option>` +

            [...reps.entries()]
                .sort((a, b) =>
                    text(a[1])
                        .localeCompare(
                            text(b[1])
                        )
                )
                .map(([id, name]) => `
                    <option value="${escapeHTML(id)}">
                        ${escapeHTML(name)}
                    </option>
                `)
                .join("");
    }
}


/* =========================================================
   DATE RANGE
   ========================================================= */

function setupDateRange() {

    const dates =
        state.orders
            .map(order => order.date)
            .filter(Boolean)
            .sort();


    if (!dates.length) return;


    const first =
        dates[0];

    const last =
        dates[dates.length - 1];


    const from =
        $("fromDate");

    const to =
        $("toDate");


    if (from) {

        from.min = first;

        from.max = last;

        from.value = first;
    }


    if (to) {

        to.min = first;

        to.max = last;

        to.value = last;
    }
}


/* =========================================================
   APPLY FILTERS
   ========================================================= */

function applyFilters() {

    let from =
        $("fromDate")?.value || "";

    let to =
        $("toDate")?.value || "";


    if (from && to && from > to) {

        const temp = from;

        from = to;

        to = temp;

        $("fromDate").value =
            from;

        $("toDate").value =
            to;
    }


    const product =
        $("productFilter")?.value || "";


    const destination =
        $("destinationFilter")?.value || "";


    const rep =
        $("repFilter")?.value || "";


    const search =
        $("searchInput")
            ?.value
            .trim()
            .toLowerCase() || "";


    state.filtered =
        state.orders.filter(order => {


            // DATE

            if (
                from &&
                order.date < from
            ) {
                return false;
            }


            if (
                to &&
                order.date > to
            ) {
                return false;
            }


            // PRODUCT

            if (
                product &&
                order.productId !== product
            ) {
                return false;
            }


            // DESTINATION

            if (
                destination &&
                order.destinationId !== destination
            ) {
                return false;
            }


            // REPRESENTATIVE

            if (
                rep &&
                order.repId !== rep
            ) {
                return false;
            }


            // SEARCH

            if (search) {

                const searchable = [

                    order.orderNo,

                    order.date,

                    order.productName,

                    order.destinationName,

                    order.repName,

                    order.customerName,

                    order.amount

                ]
                    .join(" ")
                    .toLowerCase();


                if (
                    !searchable.includes(
                        search
                    )
                ) {
                    return false;
                }
            }


            return true;
        });


    renderEverything();
}


/* =========================================================
   SUM
   ========================================================= */

function totalRevenue(orders) {

    return orders.reduce(
        (total, order) =>
            total + number(order.amount),
        0
    );
}


/* =========================================================
   KPI
   ========================================================= */

function renderKPIs() {

    const grid =
        $("kpiGrid");

    if (!grid) return;


    const orders =
        state.filtered;


    const revenue =
        totalRevenue(orders);


    const customers =
        new Set(
            orders.map(
                order => order.userId
            )
        ).size;


    const average =
        orders.length
            ? revenue / orders.length
            : 0;


    const from =
        $("fromDate")?.value || "";


    const to =
        $("toDate")?.value || "";


    let previousOrders = [];


    if (from && to) {

        const start =
            new Date(
                from + "T00:00:00"
            );

        const end =
            new Date(
                to + "T00:00:00"
            );


        const days =
            Math.round(
                (
                    end - start
                ) / 86400000
            ) + 1;


        const previousFrom =
            addDays(
                from,
                -days
            );


        const previousTo =
            addDays(
                from,
                -1
            );


        previousOrders =
            state.orders.filter(
                order =>
                    order.date >= previousFrom &&
                    order.date <= previousTo
            );
    }


    const previousRevenue =
        totalRevenue(
            previousOrders
        );


    grid.innerHTML = `

        <div class="kpi-card">

            <div class="kpi-label">
                Selected Orders
            </div>

            <div class="kpi-value">
                ${orders.length.toLocaleString("en-IN")}
            </div>

            <div class="kpi-note">
                Orders in selected range
            </div>

        </div>


        <div class="kpi-card">

            <div class="kpi-label">
                Selected Revenue
            </div>

            <div class="kpi-value">
                ${money(revenue)}
            </div>

            <div class="kpi-note">
                Total sales
            </div>

        </div>


        <div class="kpi-card">

            <div class="kpi-label">
                Average Order Value
            </div>

            <div class="kpi-value">
                ${money(average)}
            </div>

            <div class="kpi-note">
                Average per order
            </div>

        </div>


        <div class="kpi-card">

            <div class="kpi-label">
                Active Customers
            </div>

            <div class="kpi-value">
                ${customers.toLocaleString("en-IN")}
            </div>

            <div class="kpi-note">
                Unique customers
            </div>

        </div>


        <div class="kpi-card">

            <div class="kpi-label">
                Previous Period Orders
            </div>

            <div class="kpi-value">
                ${previousOrders.length.toLocaleString("en-IN")}
            </div>

            <div class="kpi-note">
                Comparison period
            </div>

        </div>


        <div class="kpi-card">

            <div class="kpi-label">
                Previous Period Revenue
            </div>

            <div class="kpi-value">
                ${money(previousRevenue)}
            </div>

            <div class="kpi-note">
                Comparison period
            </div>

        </div>


        <div class="kpi-card">

            <div class="kpi-label">
                Revenue Change
            </div>

            <div class="kpi-value">
                ${percentage(
                    revenue,
                    previousRevenue
                )}
            </div>

            <div class="kpi-note">
                Compared with previous period
            </div>

        </div>


        <div class="kpi-card">

            <div class="kpi-label">
                Order Change
            </div>

            <div class="kpi-value">
                ${percentage(
                    orders.length,
                    previousOrders.length
                )}
            </div>

            <div class="kpi-note">
                Compared with previous period
            </div>

        </div>
    `;
}


function percentage(current, previous) {

    if (!previous) {

        return current
            ? "↑ 100%"
            : "—";
    }


    const change =
        (
            (current - previous)
            / previous
        ) * 100;


    return `${
        change >= 0
            ? "↑"
            : "↓"
    } ${Math.abs(change).toFixed(1)}%`;
}


/* =========================================================
   CHART COLORS
   ========================================================= */

const chartColors = [
    "#73e6a8",
    "#8edbd0",
    "#c6b5ff",
    "#f2d59b",
    "#efb6d9",
    "#9ecbff",
    "#a8e6cf",
    "#ffd3a5"
];


/* =========================================================
   DESTROY CHART
   ========================================================= */

function destroyChart(name) {

    if (
        state.charts[name]
    ) {

        state.charts[name].destroy();

        state.charts[name] =
            null;
    }
}


/* =========================================================
   COMMON CHART OPTIONS
   ========================================================= */

function chartOptions() {

    return {

        responsive: true,

        maintainAspectRatio: false,

        animation: {
            duration: 900,
            easing: "easeOutQuart"
        },

        interaction: {
            mode: "index",
            intersect: false
        },

        plugins: {

            legend: {

                labels: {

                    color: "#dbece3",

                    usePointStyle: true,

                    padding: 15
                }
            },

            tooltip: {

                backgroundColor:
                    "#10231a",

                titleColor:
                    "#ffffff",

                bodyColor:
                    "#dbece3",

                borderColor:
                    "rgba(115,230,168,.3)",

                borderWidth: 1,

                padding: 12
            }
        },

        scales: {

            x: {

                grid: {
                    color:
                        "rgba(151,255,198,.06)"
                },

                ticks: {
                    color: "#8fa79a"
                }
            },

            y: {

                beginAtZero: true,

                grid: {
                    color:
                        "rgba(151,255,198,.06)"
                },

                ticks: {

                    color: "#8fa79a",

                    callback(value) {

                        return "₹" +
                            Number(value)
                                .toLocaleString(
                                    "en-IN"
                                );
                    }
                }
            }
        }
    };
}


/* =========================================================
   DAILY CHART
   ========================================================= */

function renderDailyChart() {

    const canvas =
        $("dailyRevenueChart");

    if (
        !canvas ||
        typeof Chart === "undefined"
    ) {
        return;
    }


    destroyChart("daily");


    const map =
        new Map();


    state.filtered.forEach(order => {

        map.set(
            order.date,

            (
                map.get(order.date) || 0
            ) +
            number(order.amount)
        );
    });


    const labels =
        [...map.keys()].sort();


    const values =
        labels.map(
            date => map.get(date)
        );


    const ctx =
        canvas.getContext("2d");


    const gradient =
        ctx.createLinearGradient(
            0,
            0,
            0,
            350
        );


    gradient.addColorStop(
        0,
        "rgba(115,230,168,.35)"
    );


    gradient.addColorStop(
        1,
        "rgba(115,230,168,.02)"
    );


    state.charts.daily =
        new Chart(
            ctx,
            {

                type: "line",

                data: {

                    labels,

                    datasets: [{

                        label:
                            "Daily Revenue",

                        data: values,

                        borderColor:
                            "#73e6a8",

                        backgroundColor:
                            gradient,

                        fill: true,

                        tension: .4,

                        borderWidth: 3,

                        pointRadius:
                            labels.length > 30
                                ? 1
                                : 3,

                        pointHoverRadius:
                            7
                    }]
                },

                options:
                    chartOptions()
            }
        );
}


/* =========================================================
   MONTHLY CHART
   ========================================================= */

function renderMonthlyChart() {

    const canvas =
        $("monthlyRevenueChart");

    if (
        !canvas ||
        typeof Chart === "undefined"
    ) {
        return;
    }


    destroyChart("monthly");


    const map =
        new Map();


    state.filtered.forEach(order => {

        const month =
            order.date.substring(
                0,
                7
            );


        map.set(
            month,

            (
                map.get(month) || 0
            ) +
            number(order.amount)
        );
    });


    const labels =
        [...map.keys()].sort();


    const values =
        labels.map(
            month => map.get(month)
        );


    state.charts.monthly =
        new Chart(
            canvas,
            {

                type: "line",

                data: {

                    labels,

                    datasets: [{

                        label:
                            "Monthly Revenue",

                        data: values,

                        borderColor:
                            "#c6b5ff",

                        backgroundColor:
                            "rgba(198,181,255,.2)",

                        fill: true,

                        tension: .4,

                        borderWidth: 3,

                        pointRadius: 4
                    }]
                },

                options:
                    chartOptions()
            }
        );
}


/* =========================================================
   PRODUCT BAR CHART
   ========================================================= */

function renderProductChart() {

    const canvas =
        $("productsChart");

    if (
        !canvas ||
        typeof Chart === "undefined"
    ) {
        return;
    }


    destroyChart("products");


    const map =
        new Map();


    state.filtered.forEach(order => {

        map.set(
            order.productName,

            (
                map.get(
                    order.productName
                ) || 0
            ) +
            number(order.amount)
        );
    });


    const rows =
        [...map.entries()]
            .sort(
                (a, b) =>
                    b[1] - a[1]
            )
            .slice(0, 10);


    state.charts.products =
        new Chart(
            canvas,
            {

                type: "bar",

                data: {

                    labels:
                        rows.map(
                            row => row[0]
                        ),

                    datasets: [{

                        label:
                            "Product Revenue",

                        data:
                            rows.map(
                                row => row[1]
                            ),

                        backgroundColor:
                            chartColors,

                        borderRadius: 8
                    }]
                },

                options: {

                    ...chartOptions(),

                    indexAxis: "y"
                }
            }
        );
}


/* =========================================================
   DESTINATION PIE
   ========================================================= */

function renderDestinationChart() {

    const canvas =
        $("destinationsChart");

    if (
        !canvas ||
        typeof Chart === "undefined"
    ) {
        return;
    }


    destroyChart(
        "destinations"
    );


    const map =
        new Map();


    state.filtered.forEach(order => {

        map.set(
            order.destinationName,

            (
                map.get(
                    order.destinationName
                ) || 0
            ) +
            number(order.amount)
        );
    });


    const rows =
        [...map.entries()]
            .sort(
                (a, b) =>
                    b[1] - a[1]
            )
            .slice(0, 8);


    state.charts.destinations =
        new Chart(
            canvas,
            {

                type: "doughnut",

                data: {

                    labels:
                        rows.map(
                            row => row[0]
                        ),

                    datasets: [{

                        data:
                            rows.map(
                                row => row[1]
                            ),

                        backgroundColor:
                            chartColors,

                        borderColor:
                            "#0e1c17",

                        borderWidth: 3
                    }]
                },

                options: {

                    responsive: true,

                    maintainAspectRatio:
                        false,

                    cutout: "58%",

                    plugins: {

                        legend: {

                            position:
                                "bottom",

                            labels: {

                                color:
                                    "#dbece3",

                                usePointStyle:
                                    true
                            }
                        },

                        tooltip: {

                            callbacks: {

                                label(context) {

                                    return (
                                        context.label +
                                        ": " +
                                        money(
                                            context.raw
                                        )
                                    );
                                }
                            }
                        }
                    }
                }
            }
        );
}


/* =========================================================
   REPRESENTATIVE CHART
   ========================================================= */

function renderRepChart() {

    const canvas =
        $("repChart");

    if (
        !canvas ||
        typeof Chart === "undefined"
    ) {
        return;
    }


    destroyChart("reps");


    const map =
        new Map();


    state.filtered.forEach(order => {

        map.set(
            order.repName,

            (
                map.get(
                    order.repName
                ) || 0
            ) +
            number(order.amount)
        );
    });


    const rows =
        [...map.entries()]
            .sort(
                (a, b) =>
                    b[1] - a[1]
            )
            .slice(0, 10);


    state.charts.reps =
        new Chart(
            canvas,
            {

                type: "bar",

                data: {

                    labels:
                        rows.map(
                            row => row[0]
                        ),

                    datasets: [{

                        label:
                            "Representative Revenue",

                        data:
                            rows.map(
                                row => row[1]
                            ),

                        backgroundColor:
                            chartColors,

                        borderRadius: 8
                    }]
                },

                options:
                    chartOptions()
            }
        );
}


/* =========================================================
   RANKING
   ========================================================= */

function ranking(
    elementId,
    key
) {

    const element =
        $(elementId);

    if (!element) return;


    const map =
        new Map();


    state.filtered.forEach(order => {

        const name =
            text(order[key]) ||
            "Unknown";


        map.set(
            name,

            (
                map.get(name) || 0
            ) +
            number(order.amount)
        );
    });


    const rows =
        [...map.entries()]
            .sort(
                (a, b) =>
                    b[1] - a[1]
            )
            .slice(0, 8);


    if (!rows.length) {

        element.innerHTML = `
            <div class="empty-state">
                No data available.
            </div>
        `;

        return;
    }


    const max =
        rows[0][1];


    element.innerHTML =
        rows.map(
            ([name, value], index) => {

                const width =
                    Math.max(
                        4,
                        (value / max) * 100
                    );


                return `

                    <div class="rank-row">

                        <div class="rank-number">
                            ${index + 1}
                        </div>

                        <div>

                            <div class="rank-name">
                                ${escapeHTML(name)}
                            </div>

                            <div class="rank-meta">
                                Revenue
                            </div>

                            <div style="
                                height:5px;
                                margin-top:7px;
                                background:rgba(255,255,255,.06);
                                border-radius:10px;
                                overflow:hidden;
                            ">

                                <div style="
                                    width:${width}%;
                                    height:100%;
                                    background:#73e6a8;
                                "></div>

                            </div>

                        </div>

                        <strong>
                            ${money(value)}
                        </strong>

                    </div>
                `;
            }
        ).join("");
}


/* =========================================================
   LEADERBOARD
   ========================================================= */

function renderLeaderboard() {

    const element =
        $("repLeaderboard");

    if (!element) return;


    const map =
        new Map();


    state.filtered.forEach(order => {

        map.set(
            order.repName,

            (
                map.get(
                    order.repName
                ) || 0
            ) +
            number(order.amount)
        );
    });


    const rows =
        [...map.entries()]
            .sort(
                (a, b) =>
                    b[1] - a[1]
            )
            .slice(0, 10);


    element.innerHTML =
        rows.map(
            ([name, revenue], index) => {

                const orders =
                    state.filtered.filter(
                        order =>
                            order.repName === name
                    ).length;


                return `

                    <div class="leader-row">

                        <div class="rank-number">
                            ${index + 1}
                        </div>

                        <div>

                            <div class="rank-name">
                                ${escapeHTML(name)}
                            </div>

                            <div class="rank-meta">
                                ${orders}
                                order${orders === 1 ? "" : "s"}
                            </div>

                        </div>

                        <strong>
                            ${money(revenue)}
                        </strong>

                    </div>
                `;
            }
        ).join("");
}


/* =========================================================
   TABLE
   ========================================================= */

function renderTable() {

    const body =
        $("ordersTableBody");

    const empty =
        $("tableEmpty");


    if (!body) return;


    const rows =
        [...state.filtered]
            .sort(
                (a, b) =>
                    b.date.localeCompare(
                        a.date
                    )
            )
            .slice(0, 100);


    body.innerHTML =
        rows.map(order => `

            <tr>

                <td>
                    #${escapeHTML(
                        order.orderNo
                    )}
                </td>

                <td>
                    ${escapeHTML(
                        order.date
                    )}
                </td>

                <td>
                    ${truncate(
                        order.customerName,
                        24
                    )}
                </td>

                <td>
                    ${truncate(
                        order.productName,
                        38
                    )}
                </td>

                <td>
                    ${truncate(
                        order.repName,
                        24
                    )}
                </td>

                <td>
                    ${truncate(
                        order.destinationName,
                        24
                    )}
                </td>

                <td>
                    ${money(
                        order.amount
                    )}
                </td>

            </tr>

        `).join("");


    if (empty) {

        empty.classList.toggle(
            "hidden",
            rows.length > 0
        );
    }
}


/* =========================================================
   CSV DOWNLOAD
   ========================================================= */

function downloadCSV() {

    if (!state.filtered.length) {

        showToast(
            "No data to download."
        );

        return;
    }


    const headers = [

        "Order",

        "Date",

        "Customer",

        "Product",

        "Representative",

        "Destination",

        "Amount"
    ];


    const rows = [

        headers,

        ...state.filtered.map(
            order => [

                order.orderNo,

                order.date,

                order.customerName,

                order.productName,

                order.repName,

                order.destinationName,

                order.amount
            ]
        )
    ];


    const csv =
        rows.map(
            row =>
                row.map(
                    value =>
                        `"${text(value)
                            .replace(
                                /"/g,
                                '""'
                            )}"`
                ).join(",")
        ).join("\n");


    const blob =
        new Blob(
            ["\uFEFF" + csv],
            {
                type:
                    "text/csv;charset=utf-8"
            }
        );


    const url =
        URL.createObjectURL(
            blob
        );


    const link =
        document.createElement(
            "a"
        );


    link.href = url;

    link.download =
        "sales-dashboard.csv";


    document.body.appendChild(
        link
    );

    link.click();

    link.remove();


    URL.revokeObjectURL(
        url
    );


    showToast(
        "CSV downloaded successfully."
    );
}


/* =========================================================
   CLEAR FILTERS
   ========================================================= */

function clearFilters() {

    setupDateRange();


    if ($("productFilter")) {
        $("productFilter").value = "";
    }


    if ($("destinationFilter")) {
        $("destinationFilter").value = "";
    }


    if ($("repFilter")) {
        $("repFilter").value = "";
    }


    if ($("searchInput")) {
        $("searchInput").value = "";
    }


    applyFilters();


    showToast(
        "Filters cleared."
    );
}


/* =========================================================
   EVENTS
   ========================================================= */

function setupEvents() {

    [

        "fromDate",

        "toDate",

        "productFilter",

        "destinationFilter",

        "repFilter",

        "searchInput"

    ].forEach(id => {

        const element =
            $(id);

        if (!element) return;


        element.addEventListener(
            "change",
            applyFilters
        );


        element.addEventListener(
            "input",
            applyFilters
        );
    });


    $("clearFiltersBtn")
        ?.addEventListener(
            "click",
            clearFilters
        );


    $("refreshBtn")
        ?.addEventListener(
            "click",
            loadData
        );


    $("downloadBtn")
        ?.addEventListener(
            "click",
            downloadCSV
        );


    $("menuBtn")
        ?.addEventListener(
            "click",
            () => {

                $("sidebar")
                    ?.classList
                    .toggle(
                        "open"
                    );
            }
        );


    document
        .querySelectorAll(
            ".nav-link"
        )
        .forEach(link => {

            link.addEventListener(
                "click",
                () => {

                    $("sidebar")
                        ?.classList
                        .remove(
                            "open"
                        );
                }
            );
        });
}


/* =========================================================
   RENDER EVERYTHING
   ========================================================= */

function renderEverything() {

    renderKPIs();

    renderDailyChart();

    renderMonthlyChart();

    renderProductChart();

    renderDestinationChart();

    renderRepChart();

    ranking(
        "topProducts",
        "productName"
    );

    ranking(
        "topDestinations",
        "destinationName"
    );

    renderLeaderboard();

    renderTable();
}


/* =========================================================
   START
   ========================================================= */

document.addEventListener(
    "DOMContentLoaded",
    () => {

        setupEvents();

        loadData();
    }
);