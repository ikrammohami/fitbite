/**
 * High-definition Printable PDF Export Engine for FitBite Meal Plans
 * Renders an aesthetic, structured printable layout and triggers native browser Print-to-PDF.
 */

export function exportMealPlanPDF(plan, clientInfo = {}) {
  const userName = clientInfo.name || clientInfo.email || 'Valued Client';
  const targetCal = clientInfo.targetCalories || plan.targetCalories || 2000;
  const focusLabel = plan.focus ? plan.focus.replace('-', ' ').toUpperCase() : 'BALANCED NUTRITION';
  const dateStr = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const allergensList = (clientInfo.allergies || []).length > 0
    ? clientInfo.allergies.join(', ')
    : 'None reported';

  const conditionsList = (clientInfo.medicalConditions || []).length > 0
    ? clientInfo.medicalConditions.join(', ')
    : 'None reported';

  // Build 7-day table rows
  const tableRows = (plan.days || []).map((d) => {
    return `
      <tr>
        <td class="day-col">
          <strong>${d.day}</strong>
          <div class="day-summary">${d.totals.calories} kcal</div>
          <div class="day-macros">P:${d.totals.protein}g C:${d.totals.carbs}g F:${d.totals.fat}g</div>
        </td>
        <td>
          <div class="meal-name">${d.meals.Breakfast?.name || '—'}</div>
          <span class="meal-cal">${d.meals.Breakfast?.calories || 0} kcal</span>
        </td>
        <td>
          <div class="meal-name">${d.meals.Lunch?.name || '—'}</div>
          <span class="meal-cal">${d.meals.Lunch?.calories || 0} kcal</span>
        </td>
        <td>
          <div class="meal-name">${d.meals.Dinner?.name || '—'}</div>
          <span class="meal-cal">${d.meals.Dinner?.calories || 0} kcal</span>
        </td>
        <td>
          <div class="meal-name">${d.meals.Snack?.name || '—'}</div>
          <span class="meal-cal">${d.meals.Snack?.calories || 0} kcal</span>
        </td>
      </tr>
    `;
  }).join('');

  // Build Grocery Checklist
  const groceryCols = (plan.groceryList || []).map((cat) => {
    const items = cat.items.map((it) => `
      <div class="checklist-item">
        <span class="checkbox-box"></span>
        <span>${it}</span>
      </div>
    `).join('');

    return `
      <div class="grocery-card">
        <h4 class="grocery-cat-title">${cat.category}</h4>
        ${items}
      </div>
    `;
  }).join('');

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>FitBite - Weekly Meal Plan (${userName})</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 12mm 15mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #1F2937;
      background: #FFFFFF;
      padding: 20px;
      font-size: 13px;
      line-height: 1.4;
    }
    .header-table {
      width: 100%;
      border-bottom: 2px solid #10B981;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .brand-title {
      font-size: 24px;
      font-weight: 800;
      color: #065F46;
      letter-spacing: -0.5px;
    }
    .brand-sub {
      font-size: 12px;
      color: #059669;
      font-weight: 600;
    }
    .info-box {
      background: #F0FDF4;
      border: 1px solid #BBF7D0;
      border-radius: 8px;
      padding: 10px 14px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .info-item {
      font-size: 12px;
    }
    .info-item strong {
      color: #065F46;
    }
    .meal-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 24px;
      page-break-inside: avoid;
    }
    .meal-table th {
      background: #065F46;
      color: #FFFFFF;
      text-align: left;
      padding: 8px 10px;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .meal-table td {
      border: 1px solid #E5E7EB;
      padding: 8px 10px;
      vertical-align: top;
    }
    .meal-table tr:nth-child(even) td {
      background: #F9FAFB;
    }
    .day-col {
      background: #F0FDF4 !important;
      border-right: 2px solid #86EFAC !important;
      min-width: 110px;
    }
    .day-summary {
      font-size: 11px;
      font-weight: 700;
      color: #059669;
      margin-top: 2px;
    }
    .day-macros {
      font-size: 10px;
      color: #6B7280;
    }
    .meal-name {
      font-weight: 600;
      color: #1F2937;
      font-size: 12px;
      margin-bottom: 2px;
    }
    .meal-cal {
      font-size: 11px;
      color: #059669;
      font-weight: 600;
    }
    .section-title {
      font-size: 15px;
      font-weight: 800;
      color: #065F46;
      margin-bottom: 10px;
      border-left: 4px solid #10B981;
      padding-left: 8px;
    }
    .grocery-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      page-break-inside: avoid;
      margin-bottom: 20px;
    }
    .grocery-card {
      border: 1px solid #E5E7EB;
      border-radius: 6px;
      padding: 10px;
      background: #FFFFFF;
    }
    .grocery-cat-title {
      font-size: 12px;
      font-weight: 700;
      color: #065F46;
      border-bottom: 1px solid #E5E7EB;
      padding-bottom: 4px;
      margin-bottom: 6px;
    }
    .checklist-item {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      color: #374151;
      margin-bottom: 4px;
    }
    .checkbox-box {
      width: 12px;
      height: 12px;
      border: 1.5px solid #9CA3AF;
      border-radius: 3px;
      display: inline-block;
      flex-shrink: 0;
    }
    .footer-note {
      text-align: center;
      font-size: 11px;
      color: #9CA3AF;
      border-top: 1px solid #E5E7EB;
      padding-top: 8px;
      margin-top: 16px;
    }
    @media print {
      body { padding: 0; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <table class="header-table">
    <tr>
      <td>
        <div class="brand-title">FitBite Personalized Meal Plan</div>
        <div class="brand-sub">Clinical Nutrition & Intelligent Wellness Engine</div>
      </td>
      <td style="text-align: right; font-size: 12px; color: #4B5563;">
        <div><strong>Client:</strong> ${userName}</div>
        <div><strong>Date Generated:</strong> ${dateStr}</div>
      </td>
    </tr>
  </table>

  <div class="info-box">
    <div class="info-item"><strong>Focus:</strong> ${focusLabel}</div>
    <div class="info-item"><strong>Daily Calorie Target:</strong> ${targetCal} kcal</div>
    <div class="info-item"><strong>Weekly Avg:</strong> ${plan.weeklyStats?.avgCalories || targetCal} kcal</div>
    <div class="info-item"><strong>Allergies Excluded:</strong> ${allergensList}</div>
    <div class="info-item"><strong>Conditions Checked:</strong> ${conditionsList}</div>
  </div>

  <h3 class="section-title">7-Day Weekly Meal Schedule</h3>
  <table class="meal-table">
    <thead>
      <tr>
        <th style="width: 14%;">Day</th>
        <th style="width: 21.5%;">Breakfast</th>
        <th style="width: 21.5%;">Lunch</th>
        <th style="width: 21.5%;">Dinner</th>
        <th style="width: 21.5%;">Healthy Snack</th>
      </tr>
    </thead>
    <tbody>
      ${tableRows}
    </tbody>
  </table>

  <h3 class="section-title" style="margin-top: 24px;">Weekly Grocery Shopping Checklist</h3>
  <div class="grocery-grid">
    ${groceryCols}
  </div>

  <div class="footer-note">
    FitBite Clinical Nutrition Engine • Powered by Personal Health Metrics • Always consult a medical professional for individual dietary requirements.
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 400);
    };
  </script>
</body>
</html>
  `;

  // Open printable window
  const printWindow = window.open('', '_blank', 'width=1100,height=800');
  if (printWindow) {
    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  } else {
    // Fallback: trigger download of HTML print file if popup blocker intervened
    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FitBite_Weekly_Meal_Plan_${userName.replace(/\s+/g, '_')}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
