let state = {
  jobs: { result: [], count: 0 },
  keyword: "",
  pagination: {
    page: 1,
    limit: 100,
    loading: false,
  },
  els: {
    wrapper: document.querySelector(".c_j_list"),
    section: document.querySelector(".s_c_j"),
    formSearch: document.querySelector(".jobs_form_c"),
    inputSearch: document.querySelector(".jobs_form_search_c"),
    btnSearchSubmit: document.querySelector(".jobs_form_btn_c"),
  },
  trackingString: "",
};

window.addEventListener("load", function () {
  updateJobs(true);
  initSearch();
});

// Fetch and update jobs
async function updateJobs(checkParams = false) {
  state.pagination.page = 1;
  state.jobs.result = [];

  renderLoader();

  if (checkParams) {
    const params = new URLSearchParams(window.location.search);
    const search = params.get("search");

    if (search) {
      state.els.inputSearch.value = search;
      state.keyword = search;
    }
  }

  await fetchJobs();

  if (!state.trackingString) setUTM();

  renderJobs();

  if (window.gsap !== undefined && window.ScrollTrigger) {
    window.ScrollTrigger.refresh();
  }
}

// Clear search input and reload all jobs
function clearSearch() {
  const input = state.els.inputSearch;

  if (input) {
    input.value = "";
    input.focus();
  }

  state.keyword = "";
  updateJobs();
}

// Render loading indicator
function renderLoader() {
  if (!state.els.wrapper) return;

  state.els.wrapper.innerHTML = "";

  const wrap = document.createElement("div");
  wrap.className = "jobs_loader-wrap";

  const loader = document.createElement("div");
  loader.className = "css-loader animate-loader";
  for (let i = 0; i < 4; i++) {
    loader.appendChild(document.createElement("div"));
  }

  wrap.appendChild(loader);
  state.els.wrapper.appendChild(wrap);
}

// Fetch jobs from API
async function fetchJobs() {
  const url = window.location.href;

  const baseURL = url.includes("webflow.io")
    ? "https://dev-api.micro1.ai/api/v1"
    : "https://prod-api.micro1.ai/api/v1";

  const headers = new Headers();
  headers.append("Content-Type", "application/json");

  try {
    const response = await fetch(
      `${baseURL}/job/portal?page=${state.pagination.page}&limit=${state.pagination.limit}&keyword=${encodeURIComponent(state.keyword)}`,
      {
        method: "POST",
        headers: headers,
        body: JSON.stringify({
          action: "get_all_jobs",
          filters: {
            type: ["EXTENDED", "CORE_TEAM"],
          },
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Request failed: ${response.status}`);
    }

    const data = await response.json();

    state.jobs.count = data.total || 0;
    state.jobs.result = Array.isArray(data.data)
      ? data.data.slice(0, state.pagination.limit)
      : [];

    console.log("Jobs loaded:", state.jobs.result.length);
  } catch (error) {
    console.error("Error fetching jobs:", error);
    state.jobs.result = [];
    state.jobs.count = 0;
  }
}

// Render jobs
function renderJobs() {
  if (!state.els.wrapper) return;

  state.els.wrapper.innerHTML = "";

  if (state.jobs.result.length === 0) {
    renderNoResults();
    return;
  }

  renderJobsList();
}

// Render jobs list
function renderJobsList() {
  const frag = document.createDocumentFragment();
  state.jobs.result.forEach((job) => {
    frag.appendChild(createJobEl(job));
  });
  state.els.wrapper.appendChild(frag);
}

// Scroll to roles section
function scrollToRoles() {
  if (window.innerWidth <= 992) return;

  const rolesSection = document.querySelector("#roles");

  if (rolesSection) {
    rolesSection.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }
}

// Create individual job element
function createJobEl(job) {
  const tag = job.job_tags?.[0];

  const link = job.apply_url ? formatLink(job.apply_url) : "#";

  const jobName = job.job_name || "";

  const compensation =
    job.ideal_hourly_rate || job.ideal_yearly_compensation
      ? "$" +
        salary(tag, job.ideal_hourly_rate, job.ideal_yearly_compensation)
      : "";

  const anchor = document.createElement("a");
  anchor.setAttribute("href", link);
  anchor.setAttribute("target", "_blank");
  anchor.setAttribute("rel", "noopener noreferrer");
  anchor.className = "c_j_item w-inline-block";

  const title = document.createElement("h1");
  title.className = "c_j_name";
  title.textContent = jobName;

  const pay = document.createElement("p");
  pay.className = "c_j_pay";
  pay.textContent = compensation;

  anchor.appendChild(title);
  anchor.appendChild(pay);

  return anchor;
}

// Render no results message
function renderNoResults() {
  const wrap = document.createElement("div");
  wrap.className = "jobs_result-0-wrap";

  const img = document.createElement("div");
  img.className = "jobs_result-0-img";

  const p = document.createElement("p");
  p.appendChild(document.createTextNode("No jobs match your search. "));

  const clear = document.createElement("span");
  clear.className = "job_result-0-clear";
  clear.setAttribute("clear-search", "");
  clear.textContent = "Clear search";

  p.appendChild(clear);
  wrap.appendChild(img);
  wrap.appendChild(p);
  state.els.wrapper.appendChild(wrap);
}

// Format compensation
function formatCompensation(amount) {
  if (!amount || amount === 0) return "0";

  if (amount >= 1000000) {
    const millions = Math.floor((amount / 1000000) * 10) / 10;
    return millions % 1 === 0 ? `${millions}M` : `${millions.toFixed(1)}M`;
  }

  if (amount >= 1000) {
    const thousands = Math.floor((amount / 1000) * 10) / 10;
    return thousands % 1 === 0 ? `${thousands}K` : `${thousands.toFixed(1)}K`;
  }

  return amount.toString();
}

// Format salary
function salary(tag, hourly, comp) {
  if (tag === "Core team") {
    if (!comp) return "";

    const minFormatted = formatCompensation(comp.min);
    const maxFormatted = formatCompensation(comp.max);

    return `${minFormatted}-${maxFormatted}/year`;
  }

  if (hourly) {
    return `${hourly.min}-${hourly.max}/hour`;
  }

  return "";
}

// Initialize search
function initSearch() {
  const form = state.els.formSearch;
  const input = state.els.inputSearch;

  if (!form || !input) return;

  let searchTimeout;

  // Prevent the clear icon from submitting the form.
  // HTML remains unchanged.
  const clearButton = form.querySelector("[clear-search]");

  if (clearButton) {
    clearButton.setAttribute("type", "button");
  }

  function performSearch() {
    clearTimeout(searchTimeout);

    const keyword = input.value.trim();

    if (keyword === state.keyword) return;

    state.keyword = keyword;

    updateJobs();
  }

  // Pressing Enter searches immediately without page reload.
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    performSearch();
  });

  // Live search while typing (300 ms debounce).
  input.addEventListener("input", function () {
    clearTimeout(searchTimeout);

    searchTimeout = setTimeout(() => {
      performSearch();
    }, 300);
  });

  // Handle the optional visible search button.
  if (state.els.btnSearchSubmit) {
    state.els.btnSearchSubmit.addEventListener("click", function (e) {
      e.preventDefault();
      performSearch();
    });
  }
}

// Handle dynamically rendered and existing clear-search elements.
// Register this only once.
document.addEventListener("click", function (e) {
  const target = e.target;

  if (!(target instanceof Element)) return;

  const clearButton = target.closest("[clear-search]");

  if (clearButton) {
    e.preventDefault();
    clearSearch();
  }
});

// Track image loading
function trackImgsLoadAll() {
  const wrappers = document.querySelectorAll("[data-track-img-load-all]");

  wrappers.forEach((el) => {
    const images = el.querySelectorAll("img");
    const count = images.length;
    let loadedCount = 0;

    if (count === 0) {
      el.classList.add("loaded");
      return;
    }

    images.forEach((img) => {
      let handled = false;

      const onLoad = () => {
        if (handled) return;
        handled = true;

        loadedCount++;

        if (count === loadedCount) {
          setTimeout(() => {
            el.classList.add("loaded");
          }, 300);
        }
      };

      if (img.complete) {
        onLoad();
      } else {
        img.addEventListener("load", onLoad, { once: true });
        img.addEventListener("error", onLoad, { once: true });
      }
    });
  });
}

// Set tracking parameters
function setUTM() {
  const { cusRef, portalParams } =
    typeof customTrackData !== "undefined" && customTrackData
      ? customTrackData
      : {};

  let finalString = portalParams || "";
  let normalizedRef = cusRef || "";

  if (!finalString.includes("utm_source") && normalizedRef) {
    if (normalizedRef.includes("google")) {
      normalizedRef = "google";
    }

    finalString += `${finalString ? "&" : ""}utm_source=${encodeURIComponent(normalizedRef)}`;
  }

  state.trackingString = finalString;
}

// Format application link with tracking parameters
function formatLink(href, queryString = state.trackingString) {
  if (!href) return "#";

  let url;
  try {
    url = new URL(href);
  } catch {
    return "#";
  }

  if (url.protocol !== "https:") return "#";

  url.search = "";
  if (queryString) {
    const params = new URLSearchParams(queryString);
    for (const [key, value] of params.entries()) {
      url.searchParams.set(key, value);
    }
  }

  return url.toString();
}

// Initialize image tracking
trackImgsLoadAll();
