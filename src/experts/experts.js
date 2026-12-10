let state = {
  jobs: { result: [], count: 0 },
  pagination: {
    page: 1,
    limit: window.innerWidth < 991 ? 3 : 6,
    loading: false,
  },
  els: {
    wrapper: document.querySelector(".jobs_min-list"),
    section: document.querySelector(".s_j_jobs"),
  },
  trackingString: "",
};

window.addEventListener("load", initJobs);

async function initJobs() {
  await fetchJobs();

  setUTM();

  renderJobs();

  if (window.gsap !== undefined) ScrollTrigger.refresh();

  initPopover();
}

async function fetchJobs() {
  const url = window.location.href;
  const baseURL = url.includes("webflow.io")
    ? "https://dev-api.micro1.ai/api/v1"
    : "https://prod-api.micro1.ai/api/v1";

  const headers = new Headers();
  headers.append("Content-Type", "application/json");

  const response = await fetch(
    `${baseURL}/job/portal?page=${state.pagination.page}&limit=${state.pagination.limit}`,
    {
      method: "POST",
      headers: headers,
      body: JSON.stringify({
        action: "get_all_jobs",
        filters: { type: ["EXPERT"] },
      }),
    },
  );

  const data = await response.json();
  state.jobs.count = data.total;

  // Ensure we only take the limit number of items
  const newJobs = data.data.slice(0, state.pagination.limit);

  // For initial load, replace the result
  state.jobs.result = newJobs;

  console.log("Jobs loaded:", state.jobs.result.length);
}

function renderJobs() {
  state.els.wrapper.innerHTML = "";

  if (state.jobs.count === 0) {
    state.els.section.remove();
    return;
  }

  renderJobsList();
}

function renderJobsList() {
  const frag = document.createDocumentFragment();
  state.jobs.result.forEach((job) => {
    frag.appendChild(createJobEl(job));
  });
  state.els.wrapper.appendChild(frag);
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

  let skills = Array.isArray(job.skills) ? job.skills : [];
  const skillsCount = skills.length;

  if (skillsCount > 3) {
    skills = skills.slice(0, 3);
  }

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
  skills.forEach((curr) => {
    const cap = document.createElement("div");
    cap.className = "jobs_skill-cap";
    const inner = document.createElement("div");
    inner.textContent = curr;
    cap.appendChild(inner);
    skillsList.appendChild(cap);
  });
  if (skillsCount > 3) {
    const moreCap = document.createElement("div");
    moreCap.className = "jobs_skill-cap";
    const moreInner = document.createElement("div");
    moreInner.textContent = `${skillsCount - 3}+`;
    moreCap.appendChild(moreInner);
    skillsList.appendChild(moreCap);
  }
  skillsWrap.appendChild(skillsList);
  topWrap.appendChild(skillsWrap);
  anchor.appendChild(topWrap);

  const bottom = document.createElement("div");
  bottom.className = "jobs_bottom";

  const salaryOuter = document.createElement("div");
  salaryOuter.setAttribute("dataset-popover", "wrapper");
  salaryOuter.className = "jobs_salary";
  const salaryInner = document.createElement("div");
  if (job.ideal_hourly_rate || job.ideal_yearly_compensation) {
    const salaryNode = salary(
      tag,
      job.ideal_hourly_rate,
      job.ideal_yearly_compensation,
    );
    if (salaryNode) salaryInner.appendChild(salaryNode);
  }
  salaryOuter.appendChild(salaryInner);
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
  if (!amount || amount === 0) return "0";

  if (amount >= 1000000) {
    const millions = Math.floor((amount / 1000000) * 10) / 10;
    return `${millions % 1 === 0 ? millions : millions.toFixed(1)}M`;
  }

  if (amount >= 1000) {
    const thousands = Math.floor((amount / 1000) * 10) / 10;
    return `${thousands % 1 === 0 ? thousands : thousands.toFixed(1)}K`;
  }

  return amount.toString();
}

function salary(tag, hourly, comp) {
  if (tag === "Core team") {
    if (!comp) return null;

    const minFormatted = formatCompensation(comp?.["min"]);
    const maxFormatted = formatCompensation(comp?.["max"]);
    const salaryText = `${minFormatted}-${maxFormatted}/yr`;

    const wrap = document.createElement("div");
    wrap.setAttribute("dataset-popover", "wrapper");
    wrap.className = "jobs_salary";

    const label = document.createElement("div");
    label.appendChild(document.createTextNode("Compensation: "));
    const bold = document.createElement("span");
    bold.className = "job_salary-bold";
    bold.textContent = `$${salaryText}`;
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

  // for non-core jobs
  if (hourly) {
    const salaryText = `${hourly?.["min"]}-${hourly?.["max"]}/h`;

    const wrap = document.createElement("div");
    wrap.className = "jobs_salary";

    const label = document.createElement("div");
    label.appendChild(document.createTextNode("Pay: "));
    const bold = document.createElement("span");
    bold.className = "job_salary-bold";
    bold.textContent = `$${salaryText}`;
    label.appendChild(bold);
    wrap.appendChild(label);

    return wrap;
  }

  return null;
}

function jobTag(tag) {
  const config = {
    "Core team": {
      className: "is-core",
      text: "This opening is for the micro1 core team as a full time employee",
    },
    "Extended team": {
      className: "is-extended",
      text: "As a contractor working with the micro1 core team closely",
    },
  };

  const wrap = document.createElement("div");
  wrap.setAttribute("dataset-popover", "wrapper");
  wrap.className = "jobs_tag_wrap";

  const target = document.createElement("div");
  target.setAttribute("dataset-popover", "target");
  target.className = `jobs_tag ${config[tag]?.className || ""}`.trim();
  target.textContent = tag || "";
  wrap.appendChild(target);

  const item = document.createElement("div");
  item.setAttribute("dataset-popover", "item");
  item.className = "popover_item";
  item.textContent = config[tag]?.text || "";
  wrap.appendChild(item);

  return wrap;
}

function initPopover() {
  const jobList = state.els.wrapper;

  console.log(jobList);

  const isMobile = window.matchMedia("(max-width: 991px)").matches;

  if (isMobile) {
    jobList.addEventListener("click", (e) => {
      const target = e.target.closest("[dataset-popover='target']");
      if (target) {
        e.preventDefault();
        const wrapper = target.closest("[dataset-popover='wrapper']");

        wrapper?.classList.toggle("show-popover");
      }
    });

    document.addEventListener("click", (e) => {
      const target = e.target.closest("[dataset-popover='target']");
      if (!target) {
        const opens = document.querySelectorAll(".show-popover");
        opens.forEach((el) => el.classList.remove("show-popover"));
      }
    });
  } else {
    jobList.addEventListener("mouseover", (e) => {
      const target = e.target.closest("[dataset-popover='target']");
      if (target) {
        console.log(e.target, target);

        const wrapper = target.closest("[dataset-popover='wrapper']");
        wrapper?.classList.add("show-popover");
      }
    });
    jobList.addEventListener("mouseout", (e) => {
      const target = e.target.closest("[dataset-popover='target']");
      if (target) {
        const wrapper = target.closest("[dataset-popover='wrapper']");
        wrapper?.classList.remove("show-popover");
      }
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

function formatLink(href, queryString = state.trackingString) {
  if (!href) return "";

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
