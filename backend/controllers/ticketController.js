import Ticket from '../models/Ticket.js';

// Helper to compute derived fields
export function formatTicket(ticket) {
  const plain = ticket.toObject ? ticket.toObject() : ticket;
  const createdAt = new Date(plain.createdAt);
  const resolvedAt = plain.resolvedAt ? new Date(plain.resolvedAt) : null;
  const now = new Date();

  // ageMinutes calculation:
  // minutes between createdAt and now (or resolvedAt if resolved).
  const ageMinutes = Math.floor(((resolvedAt || now) - createdAt) / 60000);

  // slaBreached calculation:
  // urgent: 1 hour (60m), high: 4 hours (240m), medium: 24 hours (1440m), low: 72 hours (4320m)
  const priorityTargets = {
    urgent: 60,
    high: 240,
    medium: 1440,
    low: 4320,
  };

  const targetLimit = priorityTargets[plain.priority] || 4320;
  const slaBreached = ageMinutes > targetLimit;

  return {
    ...plain,
    ageMinutes,
    slaBreached,
  };
}

// 1. Create a ticket
export const createTicket = async (req, res) => {
  try {
    const { subject, description, customerEmail, priority } = req.body;

    // Direct input validation for clear error responses (400)
    if (!subject || !description || !customerEmail || !priority) {
      return res.status(400).json({ error: 'subject, description, customerEmail, and priority are required' });
    }

    if (!['low', 'medium', 'high', 'urgent'].includes(priority)) {
      return res.status(400).json({ error: 'Invalid priority. Must be: low, medium, high, or urgent' });
    }

    // Save ticket
    const ticket = new Ticket({
      subject,
      description,
      customerEmail,
      priority,
    });

    await ticket.save();
    res.status(201).json(formatTicket(ticket));
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(val => val.message);
      return res.status(400).json({ error: messages.join(', ') });
    }
    res.status(500).json({ error: 'Server Error' });
  }
};

// 2. List tickets with combinable filters
export const getTickets = async (req, res) => {
  try {
    const { status, priority, breached } = req.query;

    const query = {};
    if (status) query.status = status;
    if (priority) query.priority = priority;

    const tickets = await Ticket.find(query).sort({ createdAt: -1 });
    let formatted = tickets.map(formatTicket);

    // Apply client-side filter for breached if requested
    if (breached === 'true') {
      formatted = formatted.filter(t => t.slaBreached);
    } else if (breached === 'false') {
      formatted = formatted.filter(t => !t.slaBreached);
    }

    res.json(formatted);
  } catch (error) {
    res.status(500).json({ error: 'Server Error' });
  }
};

// 3. Update status with strict transition rules
export const updateTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, priority, subject, description, customerEmail } = req.body;

    const ticket = await Ticket.findById(id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    // If updating status, enforce strict business rules
    if (status && status !== ticket.status) {
      const statusMap = {
        open: 0,
        in_progress: 1,
        resolved: 2,
        closed: 3,
      };

      const oldVal = statusMap[ticket.status];
      const newVal = statusMap[status];

      if (newVal === undefined) {
        return res.status(400).json({ error: `Invalid status: ${status}. Must be open, in_progress, resolved, or closed` });
      }

      if (newVal > oldVal) {
        // Forward transition: must be exactly 1 step
        if (newVal - oldVal !== 1) {
          return res.status(400).json({
            error: `Invalid status transition: Skipping forward is not allowed. Cannot move from '${ticket.status}' directly to '${status}'.`,
          });
        }
      } else {
        // Backward transition: must be exactly 1 step
        if (oldVal - newVal !== 1) {
          return res.status(400).json({
            error: `Invalid status transition: Backward movement is allowed only one step at a time. Cannot move from '${ticket.status}' to '${status}'.`,
          });
        }
      }

      // Transition approved - handle timestamps
      ticket.status = status;

      if (status === 'resolved') {
        ticket.resolvedAt = new Date();
      } else if (ticket.status !== 'resolved') {
        // If moving away from resolved (like resolved -> in_progress or resolved -> closed -> resolved etc.)
        // Actually moving back from resolved must clear resolvedAt
        ticket.resolvedAt = null;
      }
    }

    // Update other allowed fields
    if (priority) {
      if (!['low', 'medium', 'high', 'urgent'].includes(priority)) {
        return res.status(400).json({ error: 'Invalid priority. Must be: low, medium, high, or urgent' });
      }
      ticket.priority = priority;
    }
    if (subject) ticket.subject = subject;
    if (description) ticket.description = description;
    if (customerEmail) {
      ticket.customerEmail = customerEmail;
    }

    await ticket.save();
    res.json(formatTicket(ticket));
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(val => val.message);
      return res.status(400).json({ error: messages.join(', ') });
    }
    res.status(500).json({ error: 'Server Error' });
  }
};

// 4. Delete ticket
export const deleteTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const ticket = await Ticket.findByIdAndDelete(id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    res.json({ message: 'Ticket deleted successfully', id });
  } catch (error) {
    res.status(500).json({ error: 'Server Error' });
  }
};

// 5. Aggregate stats
export const getTicketStats = async (req, res) => {
  try {
    const tickets = await Ticket.find();
    const formatted = tickets.map(formatTicket);

    const statusCounts = { open: 0, in_progress: 0, resolved: 0, closed: 0 };
    const priorityCounts = { low: 0, medium: 0, high: 0, urgent: 0 };
    let breachedOpenCount = 0;

    formatted.forEach(t => {
      if (statusCounts[t.status] !== undefined) statusCounts[t.status]++;
      if (priorityCounts[t.priority] !== undefined) priorityCounts[t.priority]++;
      if (t.slaBreached && (t.status === 'open' || t.status === 'in_progress')) {
        breachedOpenCount++;
      }
    });

    res.json({
      statusCounts,
      priorityCounts,
      breachedOpenCount,
    });
  } catch (error) {
    res.status(500).json({ error: 'Server Error' });
  }
};
