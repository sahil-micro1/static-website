(() => {
  "use strict";

  const domains = new Map([
    ["ai-machine-learning", "AI & Machine Learning"],
    ["applied-engineering", "Applied Engineering"],
    ["arts-design", "Arts & Design"],
    ["business-operations", "Business Operations"],
    ["cybersecurity", "Cybersecurity"],
    ["data-analysis", "Data Analysis"],
    ["education", "Education"],
    ["finance", "Finance"],
    ["generalist", "Generalist"],
    ["humanities", "Humanities"],
    ["language-audio", "Language & Audio"],
    ["law", "Law"],
    ["medicine", "Medicine"],
    ["other", "Other"],
    ["retail-hospitality", "Retail & Hospitality"],
    ["robotics", "Robotics"],
    ["sales-marketing", "Sales & Marketing"],
    ["sciences-research", "Sciences & Research"],
    ["skilled-trades-construction", "Skilled Trades & Construction"],
    ["software-engineering", "Software Engineering"],
  ]);
  const limit = 18;
  const baseURL = location.hostname.endsWith(".webflow.io")
    ? "https://dev-api.micro1.ai/api/v1"
    : "https://prod-api.micro1.ai/api/v1";
  const state = {
    els: { wrapper: document.querySelector(".jobs_list") },
    trackingString: "",
  };
  const list = state.els.wrapper;
  const search = document.querySelector(".jobs_form_search");
  if (!list || !search) return;
  const toolbar = document.createElement("div");
  toolbar.className = "opportunities-filter";
  list.before(toolbar);

  toolbar.innerHTML = [
    '<div class="opportunities-filter_result" role="status" aria-live="polite"></div>',
    '  <details class="opportunities-filter_dropdown">',
    '    <summary><span class="opportunities-filter_label"><img class="opportunities-filter_dot" src="https://cdn.prod.website-files.com/6a04bd23eb9d40f76dac1249/6b056ba6a8e99ef96b974e93_opportunities-filter-active-dot.svg" width="6" height="6" alt="" hidden>Filter</span> <span class="opportunities-filter_selected" hidden></span>',
    '      <svg aria-hidden="true" width="10" height="6" viewBox="0 0 10 6" fill="none"><path d="m1 1 4 4 4-4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    '    </summary>',
    '    <div class="opportunities-filter_panel">',
    '      <div class="opportunities-filter_header"><span>Domain</span></div>',
    '      <div class="opportunities-filter_scroll">',
    '        <fieldset class="opportunities-filter_options" aria-label="Filter by domain"></fieldset>',
    '      </div>',
    '    </div>',
    '  </details>',
  ].join("");

  const dropdown = toolbar.querySelector("details");
  const summary = toolbar.querySelector("summary");
  const options = toolbar.querySelector("fieldset");
  const selectedCount = toolbar.querySelector(".opportunities-filter_selected");
  const activeDot = toolbar.querySelector(".opportunities-filter_dot");
  const result = toolbar.querySelector(".opportunities-filter_result");
  const sentinel = document.createElement("div");
  sentinel.className = "scroll-sentinel";
  sentinel.hidden = true;
  list.after(sentinel);

  const selected = new Set();
  let keyword = "";
  let searchTimer;
  let current;
  let allRolesCount;
  const checkboxes = new Map();
  const countLabels = new Map();
  let domainCounts;
  const scrollArea = toolbar.querySelector(".opportunities-filter_scroll");
  const clearDomains = button("Clear", "opportunities-filter_clear", () => {
    if (!selected.size) return;
    selected.clear();
    applyFilters();
  }, "Clear domain selection");
  toolbar.querySelector(".opportunities-filter_header").append(clearDomains);

  // Mount beside the form so its clipped background cannot hide the popup.
  const searchForm = search.closest(".jobs_form_form");
  if (searchForm) {
    searchForm.parentElement.classList.add("opportunities-search-filter");
    searchForm.after(dropdown);
  }
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) loadMore(current);
  }, { rootMargin: "100px" });

  for (const [slug, label] of domains) {
    const choice = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = slug;
    const count = document.createElement("span");
    count.className = "opportunities-filter_count";
    count.id = "opportunities-domain-count-" + slug;
    input.setAttribute("aria-label", label);
    input.setAttribute("aria-describedby", count.id);
    const name = document.createElement("span");
    name.className = "opportunities-filter_domain-name";
    name.textContent = label;
    choice.append(input, name, count);
    countLabels.set(slug, count);
    options.append(choice);
    checkboxes.set(slug, input);
  }

  function readURL() {
    const params = new URLSearchParams(location.search);
    keyword = (params.get("search") || "").trim();
    search.value = keyword;
    selected.clear();
    for (const slug of params.getAll("category")) {
      if (domains.has(slug)) selected.add(slug);
    }
  }

  function syncURL() {
    const url = new URL(location.href);
    url.searchParams.delete("search");
    url.searchParams.delete("category");
    if (keyword) url.searchParams.set("search", keyword);
    for (const slug of selected) url.searchParams.append("category", slug);
    if (url.href !== location.href) history.replaceState(history.state, "", url);
  }

  function button(text, className, action, ariaLabel) {
    const control = document.createElement("button");
    control.type = "button";
    control.className = className;
    control.textContent = text;
    if (ariaLabel) control.setAttribute("aria-label", ariaLabel);
    control.addEventListener("click", action);
    return control;
  }

  function renderFilters() {
    for (const [slug, input] of checkboxes) input.checked = selected.has(slug);
    const hasSelectedDomains = selected.size > 0;
    summary.classList.toggle("is-filter-active", hasSelectedDomains);
    activeDot.hidden = !hasSelectedDomains;
    selectedCount.hidden = !hasSelectedDomains;
    selectedCount.textContent = selected.size + " selected";
  }

  function applyFilters() {
    clearTimeout(searchTimer);
    keyword = search.value.trim();
    syncURL();
    refresh();
  }

  function showScrollHint() {
    scrollArea.classList.toggle("has-more", options.scrollTop + options.clientHeight < options.scrollHeight - 1);
  }

  function renderDomainCounts() {
    const counts = domainCounts?.keyword === keyword ? domainCounts.data : null;
    for (const [slug, node] of countLabels) {
      const count = counts ? (counts.get(slug) || 0) : null;
      node.parentElement.classList.toggle("is-empty", count === 0);
      node.textContent = count === null ? "" : count.toLocaleString();
    }
  }

  async function loadDomainCounts() {
    if (domainCounts?.keyword === keyword && !domainCounts.failed) return;
    domainCounts?.controller.abort();
    const request = { keyword, controller: new AbortController() };
    domainCounts = request;
    renderDomainCounts();
    const batchSize = 100;

    try {
      const first = await requestJobs(1, batchSize, request.keyword, "", request.controller.signal);
      const total = Number(first.total) || 0;
      const byDomain = new Map();
      const tally = jobs => {
        for (const job of jobs) {
          if (!domains.has(job.domain_slug)) continue;
          byDomain.set(job.domain_slug, (byDomain.get(job.domain_slug) || 0) + 1);
        }
      };
      tally(first.data);
      for (let page = 2; page <= Math.ceil(total / batchSize); page++) {
        const result = await requestJobs(page, batchSize, request.keyword, "", request.controller.signal);
        tally(result.data);
      }
      if (domainCounts !== request) return;
      request.data = byDomain;
      renderDomainCounts();
    } catch (error) {
      request.failed = true;
    }
  }

  dropdown.addEventListener("toggle", () => {
    if (!dropdown.open) return;
    options.scrollTop = 0;
    showScrollHint();
    renderDomainCounts();
    loadDomainCounts();
  });
  options.addEventListener("scroll", showScrollHint);
  options.addEventListener("change", event => {
    const input = event.target;
    if (input.checked) selected.add(input.value);
    else selected.delete(input.value);
    applyFilters();
  });
  document.addEventListener("click", event => {
    if (!dropdown.contains(event.target)) dropdown.open = false;
  });
  dropdown.addEventListener("keydown", event => {
    if (event.key === "Escape" && dropdown.open) {
      event.preventDefault();
      dropdown.open = false;
      summary.focus();
    }
  });
  search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 300);
  });
  search.addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    runSearch();
  });
  search.form?.addEventListener("submit", event => {
    event.preventDefault();
    runSearch();
  });
  document.querySelector(".jobs_form_btn")?.addEventListener("click", event => {
    event.preventDefault();
    runSearch();
  });
  document.querySelector("[job-search-holder] [clear-search]")?.addEventListener("click", clearSearch);
  window.addEventListener("popstate", () => {
    clearTimeout(searchTimer);
    readURL();
    refresh();
  });

  function runSearch() {
    clearTimeout(searchTimer);
    if (search.value.trim() !== keyword) applyFilters();
  }

  function clearSearch(event) {
    event?.preventDefault();
    search.value = "";
    runSearch();
    search.focus();
  }

  async function requestJobs(page, size, searchTerm, domain, signal) {
    const filters = { type: ["EXPERT"] };
    if (domain) filters.domain = domain;
    const params = new URLSearchParams({ page, limit: size, keyword: searchTerm });
    const response = await fetch(baseURL + "/job/portal?" + params, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "get_all_jobs", filters }),
      signal,
    });
    if (!response.ok) throw new Error("Jobs request failed: " + response.status);
    const data = await response.json();
    if (!Array.isArray(data.data)) throw new Error("Invalid jobs response");
    return data;
  }

  async function fillStream(stream, query) {
    if (stream.rows.length || stream.done) return;
    const data = await requestJobs(stream.page, limit, query.keyword, stream.domain, query.controller.signal);
    stream.total = Number(data.total) || 0;
    stream.rows = data.data.slice(0, limit);
    stream.done = stream.rows.length < limit || stream.page * limit >= stream.total;
    stream.page += 1;
  }

  async function readBatch(query) {
    const streams = query.streams.map(stream => ({ ...stream, rows: [...stream.rows] }));
    const seen = new Set(query.seen);
    const jobs = [];
    await Promise.all(streams.map(stream => fillStream(stream, query)));
    while (jobs.length < limit) {
      let next;
      for (const stream of streams) {
        if (!stream.rows.length) continue;
        if (!next || (stream.rows[0].date_posted || "") > (next.rows[0].date_posted || "")) next = stream;
      }
      if (!next) break;
      const job = next.rows.shift();
      const id = job.job_id || job.apply_url;
      if (!id || !seen.has(id)) {
        jobs.push(job);
        if (id) seen.add(id);
      }
      if (jobs.length < limit) await fillStream(next, query);
    }
    query.streams = streams;
    query.seen = seen;
    return jobs;
  }

  async function refresh() {
    current?.controller.abort();
    observer.unobserve(sentinel);
    sentinel.hidden = true;
    const query = {
      keyword,
      controller: new AbortController(),
      streams: (selected.size ? [...selected] : [""]).map(domain => ({
        domain, page: 1, total: 0, rows: [], done: false,
      })),
      seen: new Set(),
      loading: true,
    };
    current = query;
    renderFilters();
    if (dropdown.open) loadDomainCounts();
    result.textContent = "Loading roles…";
    list.setAttribute("aria-busy", "true");
    renderLoader();

    try {
      const jobs = await readBatch(query);
      if (current !== query) return;
      const count = query.streams.reduce((total, stream) => total + stream.total, 0);
      if (!query.keyword && !selected.size) allRolesCount = count;
      result.textContent = count + (count === 1 ? " role found" : " roles found");
      list.replaceChildren();
      if (jobs.length) appendJobs(jobs);
      else showEmpty(query);
      observeMore(query);
    } catch (error) {
      if (current !== query) return;
      result.textContent = "Unable to load roles";
      list.replaceChildren(button("Retry loading roles", "opportunities-filter_clear", refresh));
    } finally {
      query.loading = false;
      if (current === query) list.removeAttribute("aria-busy");
    }
  }

  function showEmpty(query) {
    const hasDomains = selected.size > 0;
    const hasFilters = Boolean(query.keyword) || hasDomains;
    const empty = document.createElement("div");
    empty.className = "opportunities-empty";

    const illustration = document.createElement("img");
    illustration.className = "opportunities-empty_icon";
    illustration.src = "https://cdn.prod.website-files.com/6a04bd23eb9d40f76dac1249/6b056c5355785cd90e01dbe7_opportunities-empty-search.svg";
    illustration.alt = "";
    illustration.width = 124;
    illustration.height = 124;

    const heading = document.createElement("h2");
    heading.className = "opportunities-empty_heading";
    heading.textContent = query.keyword
      ? "No roles match that search"
      : hasDomains ? "No roles match your selected domains" : "No open roles right now";

    const message = document.createElement("p");
    message.textContent = query.keyword
      ? "We couldn’t find anything for “" + query.keyword + "”" + (hasDomains ? " in your selected domains." : ".")
      : hasDomains ? "We couldn’t find any roles in your selected domains." : "Check back for new opportunities.";
    empty.append(illustration, heading, message);

    if (hasFilters) {
      const nextSteps = document.createElement("p");
      nextSteps.textContent = hasDomains ? "Try a different role or broaden your domains." : "Try a different role.";
      const browseAll = button("View all roles", "opportunities-empty_browse", () => {
        selected.clear();
        search.value = "";
        applyFilters();
        search.focus();
      });
      empty.append(nextSteps, browseAll);
      const updateBrowseCount = () => {
        if (current !== query || !Number.isFinite(allRolesCount) || allRolesCount < 1) return;
        browseAll.textContent = "View all " + allRolesCount.toLocaleString() + (allRolesCount === 1 ? " role" : " roles");
      };

      if (allRolesCount === undefined) {
        requestJobs(1, 1, "", "", query.controller.signal).then(data => {
          if (current !== query) return;
          const total = Number(data.total);
          if (!Number.isFinite(total) || total < 0) return;
          allRolesCount = total;
          updateBrowseCount();
        }).catch(() => {});
      } else {
        updateBrowseCount();
      }
    }
    list.append(empty);
  }

  function appendJobs(jobs) {
    const frag = document.createDocumentFragment();
    jobs.forEach((job) => {
      frag.appendChild(createJobEl(job));
    });
    list.appendChild(frag);
  }

  function observeMore(query) {
    if (!query.streams.some(stream => stream.rows.length || !stream.done)) return;
    sentinel.hidden = false;
    observer.observe(sentinel);
  }

  async function loadMore(query) {
    if (!query || current !== query || query.loading || sentinel.hidden) return;
    query.loading = true;
    observer.unobserve(sentinel);
    renderMoreLoader();
    try {
      const jobs = await readBatch(query);
      if (current !== query) return;
      list.querySelector(".jobs_loader-wrap")?.remove();
      appendJobs(jobs);
      sentinel.hidden = true;
      observeMore(query);
    } catch (error) {
      if (current !== query) return;
      list.querySelector(".jobs_loader-wrap")?.remove();
      const retry = button("Retry loading more roles", "opportunities-filter_clear", () => {
        retry.remove();
        loadMore(query);
      });
      list.append(retry);
    } finally {
      query.loading = false;
    }
  }

  readURL();
  setUTM();
  initPopover();
  refresh();

  window.addEventListener("load", refreshJobLinks);
  window.addEventListener("dgEvent", refreshJobLinks);

  function createLoaderEl() {
    const wrap = document.createElement("div");
    wrap.className = "jobs_loader-wrap";

    const loader = document.createElement("div");
    loader.className = "css-loader animate-loader";
    for (let i = 0; i < 4; i++) {
      loader.appendChild(document.createElement("div"));
    }

    wrap.appendChild(loader);
    return wrap;
  }

  function renderLoader() {
    state.els.wrapper.replaceChildren(createLoaderEl());
  }

  function renderMoreLoader() {
    if (document.querySelector(".jobs_loader-wrap")) return;
    state.els.wrapper.appendChild(createLoaderEl());
  }

  function createArrowSvg() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");

    const paths = ["M3.75 12L20.25 12", "M13.5 5.25L20.25 12L13.5 18.75"];
    paths.forEach((d) => {
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", d);
      path.setAttribute("stroke", "currentColor");
      path.setAttribute("stroke-width", "1.5");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      svg.appendChild(path);
    });

    return svg;
  }

  function createJobEl(job) {
    const tag = job.job_tags?.[0];

    const date = job.date_posted
      ? new Date(job.date_posted).toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
          day: "numeric",
        })
      : "";

    const allSkills = Array.isArray(job.skills) ? job.skills : [];
    const skills = allSkills.slice(0, 3);
    const link = job.apply_url ? formatLink(job.apply_url) : "";

    const anchor = document.createElement("a");
    if (link) anchor.setAttribute("href", link);
    anchor.setAttribute("target", "_blank");
    anchor.setAttribute("rel", "noopener noreferrer");
    anchor.className = "jobs_item w-inline-block";

    const hover = document.createElement("div");
    hover.className = "jobs_hover";
    anchor.appendChild(hover);

    const topWrap = document.createElement("div");
    topWrap.className = "jobs_top-wrap";

    const infoWrap = document.createElement("div");
    infoWrap.className = "jobs_info-wrap";
    const dateEl = document.createElement("div");
    dateEl.className = "jobs_date";
    dateEl.textContent = date;
    infoWrap.appendChild(dateEl);
    topWrap.appendChild(infoWrap);

    const nameEl = document.createElement("h2");
    nameEl.className = "jobs_name";
    nameEl.textContent = job.job_name || "";
    topWrap.appendChild(nameEl);

    const skillsWrap = document.createElement("div");
    skillsWrap.className = "jobs_skills";
    if (skills.length) {
      const reqLabel = document.createElement("div");
      reqLabel.textContent = "Required skills";
      skillsWrap.appendChild(reqLabel);
    }

    const skillsList = document.createElement("div");
    skillsList.className = "jobs_skills-list";
    skills.forEach((skill) => {
      const cap = document.createElement("div");
      cap.className = "jobs_skill-cap";
      const inner = document.createElement("div");
      inner.textContent = skill;
      cap.appendChild(inner);
      skillsList.appendChild(cap);
    });
    if (allSkills.length > 3) {
      const moreCap = document.createElement("div");
      moreCap.className = "jobs_skill-cap";
      const moreInner = document.createElement("div");
      moreInner.textContent = `${allSkills.length - 3}+`;
      moreCap.appendChild(moreInner);
      skillsList.appendChild(moreCap);
    }
    skillsWrap.appendChild(skillsList);
    topWrap.appendChild(skillsWrap);
    anchor.appendChild(topWrap);

    const bottom = document.createElement("div");
    bottom.className = "jobs_bottom";

    const salaryOuter = document.createElement("div");
    salaryOuter.className = "jobs_salary";
    if (job.ideal_hourly_rate || job.ideal_yearly_compensation) {
      const salaryNode = salary(tag, job.ideal_hourly_rate, job.ideal_yearly_compensation);
      if (salaryNode) salaryOuter.appendChild(salaryNode);
    }
    bottom.appendChild(salaryOuter);

    const cta = document.createElement("div");
    cta.className = "jobs_cta";
    const ctaIcon = document.createElement("div");
    ctaIcon.className = "jobs_cta-icon w-embed";
    ctaIcon.appendChild(createArrowSvg());
    cta.appendChild(ctaIcon);
    bottom.appendChild(cta);

    anchor.appendChild(bottom);

    return anchor;
  }

  function formatCompensation(amount) {
    if (amount == null || amount === 0) return "0";

    if (amount >= 1000000) {
      const value = Math.floor((amount / 1000000) * 10) / 10;
      return `${value % 1 === 0 ? value : value.toFixed(1)}M`;
    }

    if (amount >= 1000) {
      const value = Math.floor((amount / 1000) * 10) / 10;
      return `${value % 1 === 0 ? value : value.toFixed(1)}K`;
    }

    return amount.toString();
  }

  function salary(tag, hourly, comp) {
    if (tag === "Core team") {
      if (!comp) return null;

      const min = formatCompensation(comp.min);
      const max = formatCompensation(comp.max);

      const wrap = document.createElement("div");
      wrap.setAttribute("dataset-popover", "wrapper");
      wrap.className = "jobs_salary";

      const label = document.createElement("div");
      label.appendChild(document.createTextNode("Compensation: "));
      const bold = document.createElement("span");
      bold.className = "job_salary-bold";
      bold.textContent = `$${min}-${max}/yr`;
      label.appendChild(bold);
      wrap.appendChild(label);

      const trigger = document.createElement("div");
      trigger.setAttribute("dataset-popover", "target");
      trigger.className = "jobs_salary-trigger";
      wrap.appendChild(trigger);

      const item = document.createElement("div");
      item.setAttribute("dataset-popover", "item");
      item.className = "popover_item is-salary";
      const itemText = document.createElement("div");
      itemText.textContent =
        "Total compensation includes base salary, bonuses, and benefits.";
      item.appendChild(itemText);
      wrap.appendChild(item);

      return wrap;
    }

    if (hourly) {
      const wrap = document.createElement("div");
      wrap.className = "jobs_salary";

      const label = document.createElement("div");
      label.appendChild(document.createTextNode("Pay: "));
      const bold = document.createElement("span");
      bold.className = "job_salary-bold";
      bold.textContent = `$${hourly.min}-${hourly.max}/h`;
      label.appendChild(bold);
      wrap.appendChild(label);

      return wrap;
    }

    return null;
  }

  function initPopover() {
    const jobList = state.els.wrapper;
    if (!jobList) return;

    const isMobile = window.matchMedia("(max-width: 991px)").matches;

    if (isMobile) {
      jobList.addEventListener("click", (event) => {
        const target = event.target.closest("[dataset-popover='target']");
        if (!target) return;

        event.preventDefault();

        const wrapper = target.closest("[dataset-popover='wrapper']");
        wrapper?.classList.toggle("show-popover");
      });

      document.addEventListener("click", (event) => {
        if (event.target.closest("[dataset-popover='target']")) return;

        document.querySelectorAll(".show-popover").forEach((element) => {
          element.classList.remove("show-popover");
        });
      });
    } else {
      jobList.addEventListener("mouseover", (event) => {
        const target = event.target.closest("[dataset-popover='target']");
        if (!target) return;

        target.closest("[dataset-popover='wrapper']")
          ?.classList.add("show-popover");
      });

      jobList.addEventListener("mouseout", (event) => {
        const target = event.target.closest("[dataset-popover='target']");
        if (!target) return;

        target.closest("[dataset-popover='wrapper']")
          ?.classList.remove("show-popover");
      });
    }
  }

  function setUTM() {
    let { cusRef, portalParams } =
      typeof customTrackData !== "undefined" && customTrackData
        ? customTrackData
        : {};
    let finalString = portalParams || "";

    if (!finalString.includes("utm_source") && cusRef) {
      if (cusRef.includes("google")) cusRef = "google";

      finalString += `${finalString ? "&" : ""}utm_source=${encodeURIComponent(cusRef)}`;
    }

    state.trackingString = finalString;
  }

  function refreshJobLinks() {
    setUTM();
    if (!state.trackingString || !state.els.wrapper) return;
    state.els.wrapper.querySelectorAll("a.jobs_item[href]").forEach((anchor) => {
      const updated = formatLink(anchor.getAttribute("href"), state.trackingString);
      if (updated) anchor.href = updated;
    });
  }

  function formatLink(href, queryString) {
    if (!href) return "";
    if (!queryString) {
      if (!state.trackingString) setUTM();
      queryString = state.trackingString;
    }

    let url;
    try {
      url = new URL(href);
    } catch {
      return "";
    }

    if (url.protocol !== "https:") return "";

    url.search = "";
    if (queryString) {
      const params = new URLSearchParams(queryString);
      for (const [key, value] of params.entries()) {
        url.searchParams.set(key, value);
      }
    }

    return url.toString();
  }
})();
