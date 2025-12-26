(() => {
  const $ = (id) => document.getElementById(id);

  const form = $("form");
  const balanceEl = $("balance");
  const dateEl = $("currentDate");
  const tariffEl = $("tariff");
  const billingDayEl = $("billingDay");
  const resultEl = $("result");
  const fillExampleBtn = $("fillExample");
  const resetBtn = $("reset");

  // today for <input type="date">
  function todayISO() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  // Parse YYYY-MM-DD as LOCAL date (no timezone shift)
  function parseLocalDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0); // noon to avoid DST edge
  }

  function formatISO(d) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  function lastDayOfMonth(year, monthIndex) {
    // monthIndex: 0..11
    return new Date(year, monthIndex + 1, 0).getDate();
  }

  // Get billing date for a given month/year with either fixed day or last day.
  function billingDateFor(year, monthIndex, mode, day) {
    const last = lastDayOfMonth(year, monthIndex);
    const actualDay = mode === "last" ? last : Math.min(Math.max(1, day), last);
    return new Date(year, monthIndex, actualDay, 12, 0, 0, 0);
  }

  // Next billing date at or after current date:
  function nextBillingDate(current, mode, day) {
    const y = current.getFullYear();
    const m = current.getMonth();

    const thisMonthBill = billingDateFor(y, m, mode, day);

    // If current date is after billing date -> next month
    if (current > thisMonthBill) {
      const ny = m === 11 ? y + 1 : y;
      const nm = (m + 1) % 12;
      return billingDateFor(ny, nm, mode, day);
    }
    // else: billing date is today or later this month
    return thisMonthBill;
  }

  /**
   * Main calculation:
   * Simulate monthly charge on each billing date.
   * If before a billing date balance < tariff -> need to top up by that billing date.
   * Otherwise subtract tariff and go to next billing date.
   */
  function calculateDeadline(balance, currentDate, tariff, mode, day) {
    if (tariff <= 0) {
      return { error: "Тариф має бути більшим за 0." };
    }

    // prevent infinite loop: limit to, say, 10 years (120 months)
    let monthsLimit = 120;

    let billDate = nextBillingDate(currentDate, mode, day);
    let b = balance;

    while (monthsLimit-- > 0) {
      // Need money BEFORE this billing date charge happens
      if (b < tariff) {
        return {
          deadline: billDate,
          balanceBefore: b,
          shortage: tariff - b
        };
      }
      // Pay tariff
      b = b - tariff;

      // Move to next month billing date
      const y = billDate.getFullYear();
      const m = billDate.getMonth();
      const ny = m === 11 ? y + 1 : y;
      const nm = (m + 1) % 12;
      billDate = billingDateFor(ny, nm, mode, day);
    }

    return { error: "Занадто великий період розрахунку. Перевір дані." };
  }

  function billingMode() {
    return document.querySelector('input[name="billingMode"]:checked')?.value || "last";
  }

  function showResult(html) {
    resultEl.innerHTML = html;
    resultEl.classList.remove("hidden");
  }

  function hideResult() {
    resultEl.classList.add("hidden");
    resultEl.innerHTML = "";
  }

  // Defaults
  dateEl.value = todayISO();
  // default billing: last day
  document.querySelector('input[name="billingMode"][value="last"]').checked = true;

  // If user chooses "last", disable day input
  function syncDayInput() {
    const mode = billingMode();
    billingDayEl.disabled = mode === "last";
    billingDayEl.style.opacity = mode === "last" ? "0.5" : "1";
  }
  document.querySelectorAll('input[name="billingMode"]').forEach(r => {
    r.addEventListener("change", syncDayInput);
  });
  syncDayInput();

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    hideResult();

    const balance = Number(balanceEl.value);
    const tariff = Number(tariffEl.value);
    const iso = dateEl.value || todayISO();

    if (!Number.isFinite(balance) || balance < 0) {
      showResult(`<b>Помилка:</b> Баланс має бути числом ≥ 0.`);
      return;
    }
    if (!Number.isFinite(tariff) || tariff <= 0) {
      showResult(`<b>Помилка:</b> Тариф має бути числом > 0.`);
      return;
    }

    const current = parseLocalDate(iso);
    const mode = billingMode();
    const day = Number(billingDayEl.value);

    const res = calculateDeadline(balance, current, tariff, mode, day);

    if (res.error) {
      showResult(`<b>Помилка:</b> ${res.error}`);
      return;
    }

    const deadlineISO = formatISO(res.deadline);
    const shortage = res.shortage;

    // Мінімальна сума поповнення за умовою — МІСЯЧНИЙ ТАРИФ.
    // Але для інформативності показуємо ще "не вистачає".
    showResult(`
      <div><b>До якої дати поповнити:</b> <code>${deadlineISO}</code></div>
      <div style="margin-top:8px;">
        <b>Мінімальна сума поповнення (за умовою):</b> <code>${tariff.toFixed(2)} грн</code>
      </div>
      <div class="muted" style="margin-top:6px;">
        На цю дату на рахунку буде <code>${res.balanceBefore.toFixed(2)} грн</code>,
        не вистачає <code>${shortage.toFixed(2)} грн</code> до списання <code>${tariff.toFixed(2)} грн</code>.
      </div>
    `);
  });

  fillExampleBtn.addEventListener("click", () => {
    balanceEl.value = "655";
    dateEl.value = "2025-10-23";
    tariffEl.value = "300";
    document.querySelector('input[name="billingMode"][value="day"]').checked = true;
    billingDayEl.disabled = false;
    billingDayEl.style.opacity = "1";
    billingDayEl.value = "1";
    hideResult();
  });

  resetBtn.addEventListener("click", () => {
    balanceEl.value = "";
    tariffEl.value = "";
    dateEl.value = todayISO();
    document.querySelector('input[name="billingMode"][value="last"]').checked = true;
    syncDayInput();
    hideResult();
  });
})();
