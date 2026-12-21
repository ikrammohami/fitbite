import BBNavbar from './BBNavbar';

/**
 * Shared Client Layout matching DashboardPage.jsx design.
 * - Sticky BiteBalance top navbar (BBNavbar)
 * - Full-width container without sidebar
 * - BiteBalance footer at bottom
 */
export default function ClientLayout({ children }) {
  return (
    <div className="bb-dashboard-page" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <BBNavbar />
      <main
        style={{
          flex: 1,
          paddingTop: '95px',
          paddingBottom: '4rem',
          width: '100%',
          maxWidth: '1200px',
          margin: '0 auto',
          paddingLeft: '1.5rem',
          paddingRight: '1.5rem',
          boxSizing: 'border-box',
        }}
      >
        {children}
      </main>
      <footer className="bb-footer" style={{ marginTop: 'auto' }}>
        <p>© 2026 FitBite · BiteBalance. All Rights Reserved.</p>
      </footer>
    </div>
  );
}
