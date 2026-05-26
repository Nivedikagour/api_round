import mongoose from 'mongoose';

const ticketSchema = new mongoose.Schema({
  subject: {
    type: String,
    required: [true, 'Subject is required'],
    trim: true,
  },
  description: {
    type: String,
    required: [true, 'Description is required'],
    trim: true,
  },
  customerEmail: {
    type: String,
    required: [true, 'Customer email is required'],
    trim: true,
    lowercase: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email address'],
  },
  priority: {
    type: String,
    required: [true, 'Priority is required'],
    enum: {
      values: ['low', 'medium', 'high', 'urgent'],
      message: 'Priority must be either: low, medium, high, or urgent',
    },
  },
  status: {
    type: String,
    required: true,
    enum: {
      values: ['open', 'in_progress', 'resolved', 'closed'],
      message: 'Status must be either: open, in_progress, resolved, or closed',
    },
    default: 'open',
  },
  createdAt: {
    type: Date,
    default: Date.now,
    required: true,
  },
  resolvedAt: {
    type: Date,
    default: null,
  },
});

const Ticket = mongoose.model('Ticket', ticketSchema);

export default Ticket;
