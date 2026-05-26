import express from 'express';
import cors from 'cors';
import ticketRoutes from './routes/ticketRoutes.js';

const app = express();

app.use(cors());
app.use(express.json());

// API Routes
app.use('/api/tickets', ticketRoutes);

// Root endpoint showcasing Student Credentials
app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to DeskFlow Support Ticket API',
    developer: {
      name: 'Nivedika Gour',
      email: 'nivedikagour230874@acropolis.in',
      rollNo: '0827CI231092',
      dob: '13/08/2005',
    },
    endpoints: {
      createTicket: 'POST /api/tickets',
      listTickets: 'GET /api/tickets',
      updateTicketStatus: 'PATCH /api/tickets/:id',
      deleteTicket: 'DELETE /api/tickets/:id',
      aggregateStats: 'GET /api/tickets/stats',
    },
  });
});

export default app;
