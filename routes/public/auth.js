const express = require('express');
const router = express.Router();
const AuthController = require('../../controllers/AuthController');
const { isGuest, flashMessages } = require('../../middleware/viewAuth');

// Apply flash messages middleware
router.use(flashMessages);

// Login page
router.get('/login', isGuest, (req, res) => {
  res.render('auth/login', { 
    title: 'Login',
    activePage: 'auth'
  });
});

// Register page
router.get('/register', isGuest, (req, res) => {
  res.render('auth/register', { 
    title: 'Register',
    activePage: 'auth'
  });
});

// Handle login form submission
router.post('/login', isGuest, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      req.session.flash = { 
        error: ['Email and password are required'] 
      };
      return res.redirect('/auth/login');
    }

    // Call the API controller
    req.body = { email, password };
    const response = await AuthController.login(req, res);
    
    if (response.statusCode === 200 || (response.data && response.data.token)) {
      const redirectTo = req.session.redirectTo || '/';
      delete req.session.redirectTo;
      
      req.session.flash = { 
        success: ['Login successful!'] 
      };
      return res.redirect(redirectTo);
    } else {
      req.session.flash = { 
        error: ['Invalid email or password'] 
      };
      return res.redirect('/auth/login');
    }
  } catch (error) {
    console.error('Login error:', error);
    req.session.flash = { 
      error: ['An error occurred during login. Please try again.'] 
    };
    res.redirect('/auth/login');
  }
});

// Handle register form submission
router.post('/register', isGuest, async (req, res) => {
  try {
    const { email, password, name, confirmPassword } = req.body;

    // Validation
    if (!email || !password || !name) {
      req.session.flash = { 
        error: ['All fields are required'] 
      };
      return res.redirect('/auth/register');
    }

    if (password !== confirmPassword) {
      req.session.flash = { 
        error: ['Passwords do not match'] 
      };
      return res.redirect('/auth/register');
    }

    if (password.length < 6) {
      req.session.flash = { 
        error: ['Password must be at least 6 characters long'] 
      };
      return res.redirect('/auth/register');
    }

    // Call the API controller
    req.body = { email, password, name };
    const response = await AuthController.register(req, res);
    
    if (response.statusCode === 201 || (response.data && response.data.token)) {
      req.session.flash = { 
        success: ['Registration successful! You can now login.'] 
      };
      return res.redirect('/auth/login');
    } else {
      const errorMessage = response.data?.message || 'Registration failed';
      req.session.flash = { 
        error: [errorMessage] 
      };
      return res.redirect('/auth/register');
    }
  } catch (error) {
    console.error('Register error:', error);
    req.session.flash = { 
      error: ['An error occurred during registration. Please try again.'] 
    };
    res.redirect('/auth/register');
  }
});

// Logout
router.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

module.exports = router;