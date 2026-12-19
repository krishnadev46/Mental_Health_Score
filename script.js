(() => {
  "use strict";

  // Change this to your deployed backend URL when you host the API (e.g. on Render).
  const API_BASE = "https://mental-health-score-1-893v.onrender.com";

  const $ = (id) => document.getElementById(id);
  const form = $("predict-form"), submitBtn = $("submit-btn");
  const states = { idle: $("s-idle"), loading: $("s-loading"), result: $("s-result"), error: $("s-error") };
  const stressInput = $("stress_level");

  const show = (name) => Object.entries(states).forEach(([k, el]) => (el.hidden = k !== name));

  // Stress level buttons
  $("stress_group").querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      $("stress_group").querySelectorAll("button").forEach((b) => b.classList.remove("on"));
      btn.classList.add("on");
      stressInput.value = btn.dataset.value;
      clearError(stressInput);
    });
  });

  // Field error helpers
  function setError(input, msg) {
    const f = input.closest(".field");
    f.classList.add("bad");
    f.querySelector(".err").textContent = msg;
  }
  function clearError(input) {
    const f = input.closest(".field");
    f.classList.remove("bad");
    f.querySelector(".err").textContent = "";
  }
  form.querySelectorAll("input, select").forEach((el) => {
    el.addEventListener("input", () => clearError(el));
    el.addEventListener("change", () => clearError(el));
  });

  // Same limits as the StudentData model in main.py
  const numbers = [
    ["age", 10, 100, true],
    ["avg_daily_usage_hours", 0, 24, false],
    ["daily_unlocks", 0, Infinity, true],
    ["study_hours", 0, 24, false],
    ["physical_activity_hours", 0, 24, false],
    ["sleep_hours_per_night", 0, 24, false],
  ];
  const choices = ["gender", "country", "academic_level", "most_used_platform", "purpose_of_use", "stress_level"];

  function collect() {
    const data = {};
    const errors = [];
    numbers.forEach(([key, min, max, isInt]) => {
      const input = $(key);
      const raw = input.value.trim();
      const val = isInt ? parseInt(raw, 10) : parseFloat(raw);
      if (raw === "" || Number.isNaN(val)) errors.push([input, "Enter a number."]);
      else if (val < min || val > max) errors.push([input, max === Infinity ? `Must be ${min} or more.` : `Must be between ${min} and ${max}.`]);
      else data[key] = val;
    });
    choices.forEach((key) => {
      const input = $(key);
      const val = input.value.trim();
      if (!val) errors.push([input, key === "stress_level" ? "Pick a stress level." : "Required."]);
      else data[key] = val;
    });
    return { data, errors };
  }

  function band(score) {
    if (score < 4) return ["Needs attention", "Your habits point to high strain. Small changes to sleep or screen time can help.", "var(--bad)"];
    if (score < 7) return ["Fairly balanced", "Your routine looks steady, with room to improve.", "var(--mid)"];
    return ["Looking good", "Your habits point to a healthy baseline. Keep it up.", "var(--good)"];
  }

  function showResult(score) {
    const clamped = Math.max(0, Math.min(10, score));
    const [label, context, color] = band(clamped);
    $("score-number").textContent = score.toFixed(2);
    $("score-band").textContent = label;
    $("score-context").textContent = context;
    const fill = $("gauge-fill");
    fill.style.stroke = color;
    fill.style.transition = "none";
    fill.style.strokeDashoffset = "314";
    show("result");
    requestAnimationFrame(() => requestAnimationFrame(() => {
      fill.style.transition = "";
      fill.style.strokeDashoffset = String(314 * (1 - clamped / 10));
    }));
  }

  function showError(label, copy) {
    $("error-label").textContent = label;
    $("error-copy").textContent = copy;
    show("error");
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    form.querySelectorAll(".field").forEach((f) => f.classList.remove("bad"));

    const { data, errors } = collect();
    if (errors.length) {
      errors.forEach(([input, msg]) => setError(input, msg));
      errors[0][0].focus?.();
      return;
    }

    submitBtn.disabled = true;
    show("loading");

    try {
      const res = await fetch(`${API_BASE}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (res.status === 422) {
        const body = await res.json().catch(() => null);
        (body?.detail || []).forEach((d) => {
          const input = $(d.loc?.[d.loc.length - 1]);
          if (input) setError(input, d.msg);
        });
        return showError("Check your answers", "The server rejected some fields. They are marked in the form.");
      }
      if (!res.ok) return showError("Prediction failed", `The server returned status ${res.status}.`);

      const out = await res.json();
      if (typeof out.predicted_mental_health_score !== "number") {
        return showError("Unexpected response", "The server replied without a score.");
      }
      showResult(out.predicted_mental_health_score);
    } catch (err) {
      showError("Can't reach the server", `Could not connect to ${API_BASE}. Start the API with: python -m uvicorn main:app --reload`);
    } finally {
      submitBtn.disabled = false;
    }
  });

  $("reset-btn").addEventListener("click", () => show("idle"));
  $("retry-btn").addEventListener("click", () => show("idle"));
})();
