import React, { useState, useEffect, useRef } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function App() {
  // Ticket State
  const [tickets, setTickets] = useState([]);
  const [stats, setStats] = useState({
    statusCounts: { open: 0, in_progress: 0, resolved: 0, closed: 0 },
    priorityCounts: { low: 0, medium: 0, high: 0, urgent: 0 },
    breachedOpenCount: 0,
  });

  // Filter State
  const [filters, setFilters] = useState({
    priority: 'all',
    breached: false,
  });

  // UI State
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [dragOverColumn, setDragOverColumn] = useState(null);

  // Form State
  const [formData, setFormData] = useState({
    subject: '',
    description: '',
    customerEmail: '',
    priority: 'low',
  });
  const [formErrors, setFormErrors] = useState({});

  // Toast Helper
  const addToast = (message, type = 'success') => {
    const id = Date.now() + Math.random().toString(36).substr(2, 5);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  };

  // Fetch Tickets from backend
  const fetchTickets = async () => {
    try {
      setLoading(true);
      let url = `${API_BASE}/tickets?`;
      if (filters.priority !== 'all') {
        url += `priority=${filters.priority}&`;
      }
      if (filters.breached) {
        url += `breached=true&`;
      }

      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to fetch tickets');
      const data = await res.json();
      setTickets(data);
    } catch (err) {
      addToast(err.message || 'Error loading tickets', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Fetch Stats from backend
  const fetchStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/tickets/stats`);
      if (!res.ok) throw new Error('Failed to fetch stats');
      const data = await res.json();
      setStats(data);
    } catch (err) {
      console.error('Error fetching stats:', err);
    }
  };

  // Fetch data on filter change or mount
  useEffect(() => {
    fetchTickets();
  }, [filters]);

  // Regular stats polling to keep age and SLA metrics accurate (every 30 seconds)
  useEffect(() => {
    fetchStats();
    const interval = setInterval(() => {
      fetchStats();
      // Also silently re-fetch tickets to update live age numbers without loading screen
      let url = `${API_BASE}/tickets?`;
      if (filters.priority !== 'all') url += `priority=${filters.priority}&`;
      if (filters.breached) url += `breached=true&`;
      fetch(url)
        .then((res) => res.json())
        .then((data) => setTickets(data))
        .catch((err) => console.error(err));
    }, 30000);
    return () => clearInterval(interval);
  }, [filters]);

  // Form Validation
  const validateForm = () => {
    const errors = {};
    if (!formData.subject.trim()) {
      errors.subject = 'Subject is required';
    }
    if (!formData.description.trim()) {
      errors.description = 'Description is required';
    }
    if (!formData.customerEmail.trim()) {
      errors.customerEmail = 'Customer email is required';
    } else {
      const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
      if (!emailRegex.test(formData.customerEmail)) {
        errors.customerEmail = 'Please enter a valid email address';
      }
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Submit Ticket Form
  const handleSubmitTicket = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    try {
      setSubmitting(true);
      const res = await fetch(`${API_BASE}/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || 'Failed to create ticket');
      }

      addToast('Ticket created successfully!', 'success');
      setModalOpen(false);
      setFormData({
        subject: '',
        description: '',
        customerEmail: '',
        priority: 'low',
      });
      // Append the newly created ticket to local state if filters match
      if (filters.priority === 'all' || filters.priority === result.priority) {
        setTickets((prev) => [result, ...prev]);
      }
      fetchStats();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Update Ticket Status
  const handleUpdateStatus = async (ticketId, newStatus) => {
    try {
      const res = await fetch(`${API_BASE}/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || 'Failed to update ticket status');
      }

      // Update locally
      setTickets((prev) => prev.map((t) => (t._id === ticketId ? result : t)));
      fetchStats();
      addToast(`Ticket status updated to '${newStatus.replace('_', ' ')}'`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  // Delete Ticket
  const handleDeleteTicket = async (ticketId) => {
    if (!window.confirm('Are you sure you want to delete this ticket?')) return;
    try {
      const res = await fetch(`${API_BASE}/tickets/${ticketId}`, {
        method: 'DELETE',
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Failed to delete ticket');

      setTickets((prev) => prev.filter((t) => t._id !== ticketId));
      fetchStats();
      addToast('Ticket deleted successfully', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  // Age Formatter: minutes -> dynamic text
  const formatAge = (ageMinutes) => {
    if (ageMinutes < 60) {
      return `${ageMinutes}m`;
    }
    const hours = Math.floor(ageMinutes / 60);
    const mins = ageMinutes % 60;
    if (hours < 24) {
      return `${hours}h ${mins}m`;
    }
    const days = Math.floor(hours / 24);
    const remainingHours = hours % 24;
    return `${days}d ${remainingHours}h`;
  };

  // HTML5 Drag and Drop Handlers
  const handleDragStart = (e, ticket) => {
    e.dataTransfer.setData('application/json', JSON.stringify(ticket));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDragEnter = (e, status) => {
    e.preventDefault();
    setDragOverColumn(status);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setDragOverColumn(null);
  };

  const handleDrop = async (e, targetStatus) => {
    e.preventDefault();
    setDragOverColumn(null);
    try {
      const dataStr = e.dataTransfer.getData('application/json');
      if (!dataStr) return;
      const ticket = JSON.parse(dataStr);

      if (ticket.status === targetStatus) return; // Dropped in the same column

      await handleUpdateStatus(ticket._id, targetStatus);
    } catch (err) {
      console.error('Drag drop error:', err);
    }
  };

  // Helper to determine allowed transitions (to hide/show buttons)
  const isTransitionAllowed = (currentStatus, targetStatus) => {
    const statusMap = {
      open: 0,
      in_progress: 1,
      resolved: 2,
      closed: 3,
    };
    const oldVal = statusMap[currentStatus];
    const newVal = statusMap[targetStatus];

    if (newVal === oldVal) return false;
    if (newVal > oldVal) {
      return newVal - oldVal === 1; // Forward transition must be exactly 1 step
    } else {
      return oldVal - newVal === 1; // Backward transition must be exactly 1 step
    }
  };

  const columns = [
    { title: 'Open', key: 'open' },
    { title: 'In Progress', key: 'in_progress' },
    { title: 'Resolved', key: 'resolved' },
    { title: 'Closed', key: 'closed' },
  ];

  return (
    <div className="app-container">
      {/* Header section with credentials */}
      <header className="app-header">
        <div className="logo-section">
          <h1>DeskFlow <span>⚡</span></h1>
          <p>Support Ticket Triage Board</p>
        </div>
        <div className="student-badge">
          <span className="name">Nivedika Gour</span>
          <span className="info">Roll: 0827CI231092 | DOB: 13/08/2005</span>
          <span className="info">nivedikagour230874@acropolis.in</span>
        </div>
      </header>

      {/* Stats strip */}
      <section className="stats-strip">
        <div className="stat-card">
          <div className="stat-info">
            <div className="label">Open Tickets</div>
            <div className="value">{stats.statusCounts.open}</div>
          </div>
          <div className="stat-icon-wrapper" style={{ backgroundColor: 'rgba(59, 130, 246, 0.15)', color: 'var(--color-open)' }}>
            O
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-info">
            <div className="label">In Progress</div>
            <div className="value">{stats.statusCounts.in_progress}</div>
          </div>
          <div className="stat-icon-wrapper" style={{ backgroundColor: 'rgba(245, 158, 11, 0.15)', color: 'var(--color-in-progress)' }}>
            P
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-info">
            <div className="label">Resolved</div>
            <div className="value">{stats.statusCounts.resolved}</div>
          </div>
          <div className="stat-icon-wrapper" style={{ backgroundColor: 'rgba(16, 185, 129, 0.15)', color: 'var(--color-resolved)' }}>
            R
          </div>
        </div>
        <div className="stat-card breach-card">
          <div className="stat-info">
            <div className="label">SLA Breached</div>
            <div className="value">{stats.breachedOpenCount}</div>
          </div>
          <div className="stat-icon-wrapper">
            ⚠
          </div>
        </div>
      </section>

      {/* Control panel (Filters + New ticket button) */}
      <section className="control-panel">
        <div className="filter-group">
          <div className="filter-item">
            <label htmlFor="priority-filter">Filter Priority:</label>
            <select
              id="priority-filter"
              className="filter-select"
              value={filters.priority}
              onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))}
            >
              <option value="all">All Priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div className="filter-item">
            <label className="checkbox-container">
              <input
                type="checkbox"
                checked={filters.breached}
                onChange={(e) => setFilters((f) => ({ ...f, breached: e.target.checked }))}
              />
              <span className="checkbox-custom"></span>
              SLA Breached Only
            </label>
          </div>
        </div>
        <button className="btn" onClick={() => setModalOpen(true)}>
          Create Ticket +
        </button>
      </section>

      {/* Main Ticket board */}
      <main className="board-container">
        {columns.map((col) => {
          const colTickets = tickets.filter((t) => t.status === col.key);
          return (
            <div
              key={col.key}
              className={`board-column ${dragOverColumn === col.key ? 'drag-over' : ''}`}
              onDragOver={handleDragOver}
              onDragEnter={(e) => handleDragEnter(e, col.key)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, col.key)}
            >
              <div className="column-header">
                <span className="column-title">
                  <span className={`column-dot ${col.key}`}></span>
                  {col.title}
                </span>
                <span className="column-count">{loading ? '...' : colTickets.length}</span>
              </div>
              <div className="column-cards">
                {loading && tickets.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    Loading...
                  </div>
                ) : colTickets.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)', fontSize: '0.8rem', border: '1px dashed var(--border-color)', borderRadius: '10px' }}>
                    No tickets
                  </div>
                ) : (
                  colTickets.map((ticket) => (
                    <div
                      key={ticket._id}
                      className={`ticket-card ${ticket.slaBreached ? 'sla-breached' : ''}`}
                      draggable="true"
                      onDragStart={(e) => handleDragStart(e, ticket)}
                    >
                      <div className="card-header">
                        <span className="card-subject">{ticket.subject}</span>
                        <span className={`badge priority-${ticket.priority}`}>{ticket.priority}</span>
                      </div>
                      <p className="card-desc">{ticket.description}</p>
                      <div className="card-meta">
                        <span className="card-email" title={ticket.customerEmail} style={{ maxWidth: '110px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ticket.customerEmail}
                        </span>
                        <span className={`card-age ${ticket.slaBreached ? 'breached' : ''}`}>
                          ⏱ {formatAge(ticket.ageMinutes)}
                          {ticket.slaBreached && ' (Breached)'}
                        </span>
                      </div>
                      <div className="card-actions">
                        <button
                          className="action-btn delete-btn"
                          title="Delete Ticket"
                          onClick={() => handleDeleteTicket(ticket._id)}
                        >
                          🗑
                        </button>
                        {col.key !== 'open' && isTransitionAllowed(ticket.status, 'open') && (
                          <button
                            className="action-btn"
                            title="Move to Open"
                            onClick={() => handleUpdateStatus(ticket._id, 'open')}
                          >
                            ←
                          </button>
                        )}
                        {isTransitionAllowed(ticket.status, 'in_progress') && (
                          <button
                            className="action-btn"
                            title="Move to In Progress"
                            style={{ color: 'var(--color-in-progress)' }}
                            onClick={() => handleUpdateStatus(ticket._id, 'in_progress')}
                          >
                            {ticket.status === 'open' ? '→' : '←'}
                          </button>
                        )}
                        {isTransitionAllowed(ticket.status, 'resolved') && (
                          <button
                            className="action-btn"
                            title="Move to Resolved"
                            style={{ color: 'var(--color-resolved)' }}
                            onClick={() => handleUpdateStatus(ticket._id, 'resolved')}
                          >
                            {ticket.status === 'in_progress' ? '→' : '←'}
                          </button>
                        )}
                        {col.key !== 'closed' && isTransitionAllowed(ticket.status, 'closed') && (
                          <button
                            className="action-btn"
                            title="Move to Closed"
                            style={{ color: 'var(--color-closed)' }}
                            onClick={() => handleUpdateStatus(ticket._id, 'closed')}
                          >
                            →
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </main>

      {/* Create Ticket Modal */}
      {modalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Create New Support Ticket</h3>
              <button className="close-btn" onClick={() => setModalOpen(false)}>
                &times;
              </button>
            </div>
            <form onSubmit={handleSubmitTicket}>
              <div className="form-body">
                <div className="form-group">
                  <label htmlFor="ticket-subject">Subject</label>
                  <input
                    id="ticket-subject"
                    type="text"
                    className="form-input"
                    placeholder="Enter issue summary..."
                    value={formData.subject}
                    onChange={(e) => setFormData((d) => ({ ...d, subject: e.target.value }))}
                  />
                  {formErrors.subject && <span className="form-error">{formErrors.subject}</span>}
                </div>
                <div className="form-group">
                  <label htmlFor="ticket-desc">Description</label>
                  <textarea
                    id="ticket-desc"
                    rows="3"
                    className="form-input"
                    placeholder="Provide a detailed description of the issue..."
                    style={{ resize: 'vertical' }}
                    value={formData.description}
                    onChange={(e) => setFormData((d) => ({ ...d, description: e.target.value }))}
                  />
                  {formErrors.description && <span className="form-error">{formErrors.description}</span>}
                </div>
                <div className="form-group">
                  <label htmlFor="ticket-email">Customer Email</label>
                  <input
                    id="ticket-email"
                    type="text"
                    className="form-input"
                    placeholder="customer@domain.com"
                    value={formData.customerEmail}
                    onChange={(e) => setFormData((d) => ({ ...d, customerEmail: e.target.value }))}
                  />
                  {formErrors.customerEmail && <span className="form-error">{formErrors.customerEmail}</span>}
                </div>
                <div className="form-group">
                  <label htmlFor="ticket-priority">Priority</label>
                  <select
                    id="ticket-priority"
                    className="filter-select"
                    style={{ width: '100%' }}
                    value={formData.priority}
                    onChange={(e) => setFormData((d) => ({ ...d, priority: e.target.value }))}
                  >
                    <option value="low">Low Priority (72 Hours)</option>
                    <option value="medium">Medium Priority (24 Hours)</option>
                    <option value="high">High Priority (4 Hours)</option>
                    <option value="urgent">Urgent Priority (1 Hour)</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={submitting}>
                  {submitting ? 'Creating...' : 'Create Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Toast Notifications */}
      <div className="toast-container">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast ${toast.type}`}>
            <span>{toast.type === 'error' ? '❌' : '✅'}</span>
            <div>{toast.message}</div>
          </div>
        ))}
      </div>

      {/* Professional Footer with Student Info */}
      <footer className="app-footer">
        <div>&copy; {new Date().getFullYear()} DeskFlow Triage. All rights reserved.</div>
        <div className="footer-creds">
          <span>Name: <strong>Nivedika Gour</strong></span>
          <span className="footer-bullet"></span>
          <span>Roll No: <strong>0827CI231092</strong></span>
          <span className="footer-bullet"></span>
          <span>Email: <strong>nivedikagour230874@acropolis.in</strong></span>
          <span className="footer-bullet"></span>
          <span>DOB: <strong>13/08/2005</strong></span>
        </div>
      </footer>
    </div>
  );
}

export default App;
