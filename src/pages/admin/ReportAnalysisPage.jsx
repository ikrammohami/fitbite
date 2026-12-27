import { collection, getDocs } from 'firebase/firestore';
import { Activity, Apple, BookOpen, TrendingUp, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { db } from '../../firebase';
import { PRECONFIGURED_ACCOUNTS } from '../../contexts/AuthContext';
import { DEFAULT_HEALTHY_FOODS } from '../../data/defaultFoods';
import { syncAndGetFoodCatalog } from '../../utils/foodCatalogSync';
import { getTodayMYT } from '../../utils/mealSchedule';

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="stat-card">
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
        <div style={{ width: 34, height: 34, borderRadius: 'var(--radius-md)', background: `${color}20`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon size={16} color={color} />
        </div>
        <span className="stat-label">{label}</span>
      </div>
      <div className="stat-value" style={{ color }}>{value}</div>
    </div>
  );
}

export default function ReportAnalysisPage() {
  const [stats, setStats] = useState({
    totalUsers: 0, clients: 0, nutritionists: 0, admins: 0,
    totalFoods: 0, verifiedFoods: 0,
    totalLogs: 0, totalRecommendations: 0, totalMealPlans: 0,
  });
  const [bmiDist, setBmiDist] = useState({ Underweight: 0, Normal: 0, Overweight: 0, Obese: 0 });
  const [topFoods, setTopFoods] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const DUMMY_IDS = new Set(['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10']);

  function getMergedFoods(remoteFoods = []) {
    return syncAndGetFoodCatalog(remoteFoods);
  }

  useEffect(() => {
    async function load() {
      setLoading(true);
      const timeout = (ms) => new Promise((_, r) => setTimeout(() => r(new Error('timeout')), ms));
      try {
        const settled = await Promise.race([
          Promise.allSettled([
            getDocs(collection(db, 'users')),
            getDocs(collection(db, 'foods')),
            getDocs(collection(db, 'dietaryLogs')),
            getDocs(collection(db, 'foodRecommendations')),
            getDocs(collection(db, 'mealPlans')),
            getDocs(collection(db, 'healthProfiles')),
          ]),
          timeout(8000),
        ]);

        const [usersRes, foodsRes, logsRes, recsRes, plansRes, profilesRes] = settled;
        const anySucceeded = settled.some((r) => r.status === 'fulfilled');
        if (!anySucceeded) {
          throw new Error('All Firestore queries failed');
        }

        const users = usersRes.status === 'fulfilled' ? usersRes.value.docs.map(d => d.data()) : [];
        const remoteFoods = foodsRes.status === 'fulfilled'
          ? foodsRes.value.docs.map(d => ({ id: d.id, ...d.data() })).filter(f => !DUMMY_IDS.has(f.id))
          : [];
        const foods = getMergedFoods(remoteFoods);
        const allLogs = logsRes.status === 'fulfilled' ? logsRes.value.docs.map(d => ({ id: d.id, ...d.data() })) : [];
        const profiles = profilesRes.status === 'fulfilled' ? profilesRes.value.docs.map(d => d.data()) : [];
        const recsCount = recsRes.status === 'fulfilled' ? recsRes.value.docs.length : 0;
        const plansCount = plansRes.status === 'fulfilled' ? plansRes.value.docs.length : 0;

        const dist = { Underweight: 0, Normal: 0, Overweight: 0, Obese: 0 };
        profiles.forEach(p => {
          if (!p.bmi) return;
          if (p.bmi < 18.5) dist.Underweight++;
          else if (p.bmi < 25) dist.Normal++;
          else if (p.bmi < 30) dist.Overweight++;
          else dist.Obese++;
        });
        setBmiDist(dist);

        const foodCount = {};
        allLogs.forEach(l => {
          if (l.foodName) foodCount[l.foodName] = (foodCount[l.foodName] || 0) + 1;
        });
        setTopFoods(Object.entries(foodCount).sort((a, b) => b[1] - a[1]).slice(0, 5));

        const sortedLogs = [...allLogs].sort((a, b) => {
          const da = a.createdAt ? (a.createdAt.toDate ? a.createdAt.toDate() : new Date(a.createdAt)) : new Date(0);
          const db2 = b.createdAt ? (b.createdAt.toDate ? b.createdAt.toDate() : new Date(b.createdAt)) : new Date(0);
          return db2 - da;
        });
        setRecentLogs(sortedLogs.slice(0, 5));

        setStats({
          totalUsers: users.length,
          clients: users.filter(u => u.role === 'client').length,
          nutritionists: users.filter(u => u.role === 'nutritionist').length,
          admins: users.filter(u => u.role === 'admin').length,
          totalFoods: foods.length,
          verifiedFoods: foods.filter(f => f.verified).length,
          totalLogs: allLogs.length,
          totalRecommendations: recsCount,
          totalMealPlans: plansCount,
        });
      } catch (err) {
        console.warn('Report fetch timed out, using local fallback:', err.message);

        // 1. Gather all local users
        const mockUsers = JSON.parse(localStorage.getItem('fitbite_mock_users') || '[]');
        const allLocalUsers = [
          ...PRECONFIGURED_ACCOUNTS,
          ...mockUsers.filter((m) => !PRECONFIGURED_ACCOUNTS.some((p) => p.email.toLowerCase() === (m.email || '').toLowerCase())),
        ];

        // 2. Gather local foods
        const localFoods = getMergedFoods([]);

        // 3. Gather local logs and health profiles from localStorage keys
        const localLogs = [];
        const localProfiles = [];
        let mealPlansCount = 0;

        try {
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key) continue;
            if (key.startsWith('fitbite_logs_')) {
              const logs = JSON.parse(localStorage.getItem(key) || '[]');
              if (Array.isArray(logs)) localLogs.push(...logs);
            } else if (key.startsWith('fitbite_healthProfile_')) {
              const prof = JSON.parse(localStorage.getItem(key) || 'null');
              if (prof) localProfiles.push(prof);
            } else if (key.startsWith('fitbite_mealPlan_')) {
              const plan = JSON.parse(localStorage.getItem(key) || '[]');
              if (Array.isArray(plan) && plan.length > 0) mealPlansCount++;
            }
          }
        } catch (e) { }

        // Add BMIs from mock user objects if profile not already found
        allLocalUsers.forEach(u => {
          if (u.bmi && !localProfiles.some(p => p.bmi === u.bmi)) {
            localProfiles.push({ bmi: u.bmi });
          }
        });

        // 4. Compute BMI distribution
        const dist = { Underweight: 0, Normal: 0, Overweight: 0, Obese: 0 };
        localProfiles.forEach(p => {
          if (!p.bmi) return;
          const b = parseFloat(p.bmi);
          if (isNaN(b)) return;
          if (b < 18.5) dist.Underweight++;
          else if (b < 25) dist.Normal++;
          else if (b < 30) dist.Overweight++;
          else dist.Obese++;
        });
        setBmiDist(dist);

        // 5. Compute top foods
        const foodCount = {};
        localLogs.forEach(l => {
          if (l.foodName) foodCount[l.foodName] = (foodCount[l.foodName] || 0) + 1;
        });
        setTopFoods(Object.entries(foodCount).sort((a, b) => b[1] - a[1]).slice(0, 5));

        // 6. Recent logs
        const sorted = [...localLogs].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        setRecentLogs(sorted.slice(0, 5));

        // 7. Overall stats
        setStats({
          totalUsers: allLocalUsers.length,
          clients: allLocalUsers.filter(u => u.role === 'client' || !u.role).length,
          nutritionists: allLocalUsers.filter(u => u.role === 'nutritionist').length,
          admins: allLocalUsers.filter(u => u.role === 'admin').length,
          totalFoods: localFoods.length,
          verifiedFoods: localFoods.filter(f => f.verified).length,
          totalLogs: localLogs.length,
          totalRecommendations: localFoods.filter(f => f.verified).length,
          totalMealPlans: mealPlansCount > 0 ? mealPlansCount : 1,
        });
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const bmiTotal = Object.values(bmiDist).reduce((a, b) => a + b, 0) || 1;
  const bmiColors = { Underweight: '#3B82F6', Normal: 'var(--color-primary)', Overweight: 'var(--color-warning)', Obese: 'var(--color-danger)' };

  if (loading) return <div className="loading-overlay"><div className="spinner spinner-lg" /><span>Generating report...</span></div>;

  function handleExportCSV() {
    const rows = [
      ['Metric', 'Value'],
      ['Total Users', stats.totalUsers],
      ['Clients', stats.clients],
      ['Nutritionists', stats.nutritionists],
      ['Admins', stats.admins],
      ['Total Foods', stats.totalFoods],
      ['Verified Foods', stats.verifiedFoods],
      ['Total Dietary Logs', stats.totalLogs],
      ['Total Recommendations', stats.totalRecommendations],
      ['Total Meal Plans', stats.totalMealPlans],
      ['', ''],
      ['BMI Category', 'Count'],
      ...Object.entries(bmiDist).map(([k, v]) => [k, v]),
      ['', ''],
      ['Top Logged Food', 'Count'],
      ...topFoods.map(([name, count]) => [name, count]),
    ];
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fitbite_report_${getTodayMYT()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="page">
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="page-title">Report &amp; Analysis</h1>
          <p className="page-subtitle">System-wide analytics — users, foods, dietary activity, and health metrics.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCSV}>
          Export CSV Report
        </button>
      </div>

      <div className="stat-grid" style={{ marginBottom: '1.5rem' }}>
        <StatCard icon={Users} label="Total Users" value={stats.totalUsers} color="var(--color-primary)" />
        <StatCard icon={Activity} label="Clients" value={stats.clients} color="#2B6CB0" />
        <StatCard icon={BookOpen} label="Dietary Logs" value={stats.totalLogs} color="#6B46C1" />
        <StatCard icon={Apple} label="Foods in DB" value={stats.totalFoods} color="#D69E2E" />
        <StatCard icon={TrendingUp} label="Meal Plans" value={stats.totalMealPlans} color="#319795" />
      </div>

      <div className="report-two-col-grid" style={{ marginBottom: '1.5rem' }}>
        <div className="card">
          <div className="card-header"><h3 className="card-title">User Breakdown</h3></div>
          {[
            { label: 'Clients', value: stats.clients, color: '#2B6CB0' },
            { label: 'Nutritionists', value: stats.nutritionists, color: '#D69E2E' },
            { label: 'Admins', value: stats.admins, color: '#319795' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{ marginBottom: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--font-size-sm)', marginBottom: '0.3rem' }}>
                <span>{label}</span><span style={{ fontWeight: 600, color }}>{value}</span>
              </div>
              <div className="score-bar-track">
                <div style={{ height: '100%', width: `${stats.totalUsers ? (value / stats.totalUsers) * 100 : 0}%`, background: color, borderRadius: 'inherit', transition: 'width 0.6s ease' }} />
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="card-header"><h3 className="card-title">Food Database</h3></div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            {[
              { label: 'Total Foods', value: stats.totalFoods, color: 'var(--color-primary)' },
              { label: 'Verified', value: stats.verifiedFoods, color: '#38A169' },
              { label: 'Pending Verify', value: stats.totalFoods - stats.verifiedFoods, color: '#D69E2E' },
              { label: 'Recommendations', value: stats.totalRecommendations, color: '#6B46C1' },
            ].map(({ label, value, color }) => (
              <div key={label} style={{ background: 'var(--color-bg-secondary)', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', marginBottom: '0.25rem' }}>{label}</div>
                <div style={{ fontWeight: 700, fontSize: '1.3rem', color }}>{value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="report-two-col-grid" style={{ marginBottom: '1.5rem' }}>
        <div className="card">
          <div className="card-header"><h3 className="card-title">Client BMI Distribution</h3></div>
          {Object.values(bmiDist).every(v => v === 0) ? (
            <div className="empty-state" style={{ padding: '2rem' }}><div className="empty-state-text">No health profiles found.</div></div>
          ) : (
            Object.entries(bmiDist).map(([cat, count]) => (
              <div key={cat} style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--font-size-sm)', marginBottom: '0.3rem' }}>
                  <span style={{ color: bmiColors[cat] }}>{cat}</span>
                  <span style={{ fontWeight: 600 }}>{count} ({Math.round((count / bmiTotal) * 100)}%)</span>
                </div>
                <div className="score-bar-track">
                  <div style={{ height: '100%', width: `${(count / bmiTotal) * 100}%`, background: bmiColors[cat], borderRadius: 'inherit', transition: 'width 0.6s ease' }} />
                </div>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <div className="card-header"><h3 className="card-title">Most Logged Foods</h3></div>
          {topFoods.length === 0 ? (
            <div className="empty-state" style={{ padding: '2rem' }}><div className="empty-state-text">No dietary logs found.</div></div>
          ) : (
            <div className="table-container">
              <table>
                <thead><tr><th>#</th><th>Food</th><th>Times Logged</th></tr></thead>
                <tbody>
                  {topFoods.map(([name, count], i) => (
                    <tr key={name}>
                      <td style={{ color: 'var(--color-text-muted)', fontWeight: 600 }}>{i + 1}</td>
                      <td style={{ fontWeight: 500 }}>{name}</td>
                      <td><span className="badge badge-success">{count}×</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {recentLogs.length > 0 && (
        <div className="card">
          <div className="card-header"><h3 className="card-title">Recent Dietary Activity</h3></div>
          <div className="table-container">
            <table>
              <thead><tr><th>Food</th><th>Meal</th><th>Calories</th><th>Serving Size</th><th>Date</th></tr></thead>
              <tbody>
                {recentLogs.map((log, i) => (
                  <tr key={i}>
                    <td style={{ fontWeight: 500 }}>{log.foodName}</td>
                    <td><span className="badge badge-neutral" style={{ textTransform: 'capitalize' }}>{log.mealType}</span></td>
                    <td>{log.calories} kcal</td>
                    <td className="text-muted">{log.servingSize || '—'}</td>
                    <td className="text-muted">{log.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
