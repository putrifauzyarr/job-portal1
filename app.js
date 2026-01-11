const express = require('express');
const path = require('path');
const session = require('express-session');
const helmet = require('helmet');
const morgan = require('morgan');
const cors = require('cors');
require('dotenv').config();

const app = express();

// Middleware
app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Session
app.use(session({
  secret: process.env.SESSION_SECRET || 'job-portal-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { 
    secure: process.env.NODE_ENV === 'production',
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
  }
}));

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Make user data available to all views
app.use((req, res, next) => {
  res.locals.user = req.session.userId ? {
    id: req.session.userId,
    email: req.session.userEmail,
    name: req.session.userName,
    role: req.session.userRole
  } : null;
  next();
});

// Routes
const indexRoutes = require('./routes/index');
const usersRoutes = require('./routes/users');
const authPublicRoutes = require('./routes/public/auth');
const adminPublicRoutes = require('./routes/public/admin');
const jobsPublicRoutes = require('./routes/public/jobs');
const apiAuthRoutes = require('./routes/api/auth');
const apiVacanciesRoutes = require('./routes/api/vacancies');
const apiAdminRoutes = require('./routes/api/admin');
const apiMemberRoutes = require('./routes/api/member');

app.use('/', indexRoutes);
app.use('/users', usersRoutes);
app.use('/auth', authPublicRoutes);
app.use('/admin', adminPublicRoutes);
app.use('/jobs', jobsPublicRoutes);
app.use('/api/auth', apiAuthRoutes);
app.use('/api/vacancies', apiVacanciesRoutes);
app.use('/api/admin', apiAdminRoutes);
app.use('/api/member', apiMemberRoutes);

// Error handling
app.use((req, res) => {
  res.status(404).render('error', { 
    title: 'Page Not Found',
    message: 'The page you are looking for does not exist.' 
  });
});

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).render('error', { 
    title: 'Internal Server Error',
    message: 'Something went wrong. Please try again later.' 
  });
});

module.exports = app;