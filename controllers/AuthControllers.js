const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../prisma/client');

class AuthController {
  async register(req, res) {
    try {
      const { email, password, name } = req.body;

      // Validation
      if (!email || !password || !name) {
        return res.status(400).json({ 
          error: 'Validation error',
          message: 'Email, password, and name are required' 
        });
      }

      if (password.length < 6) {
        return res.status(400).json({ 
          error: 'Validation error',
          message: 'Password must be at least 6 characters long' 
        });
      }

      // Check if user exists
      const existingUser = await prisma.user.findUnique({ where: { email } });
      if (existingUser) {
        return res.status(400).json({ 
          error: 'Registration failed',
          message: 'Email already registered' 
        });
      }

      // Hash password
      const hashedPassword = await bcrypt.hash(password, 10);

      // Create user
      const user = await prisma.user.create({
        data: {
          email,
          password: hashedPassword,
          name,
          role: 'MEMBER',
        },
      });

      // Create JWT token
      const token = jwt.sign(
        { 
          userId: user.id, 
          email: user.email, 
          role: user.role 
        },
        process.env.JWT_SECRET,
        { expiresIn: '24h' }
      );

      res.status(201).json({ 
        message: 'Registration successful', 
        token,
        user: { 
          id: user.id, 
          email: user.email, 
          name: user.name, 
          role: user.role 
        }
      });
    } catch (error) {
      console.error('Registration error:', error);
      res.status(500).json({ 
        error: 'Registration failed',
        message: 'An error occurred during registration' 
      });
    }
  }

  async login(req, res) {
    try {
      const { email, password } = req.body;

      // Validation
      if (!email || !password) {
        return res.status(400).json({ 
          error: 'Validation error',
          message: 'Email and password are required' 
        });
      }

      // Find user
      const user = await prisma.user.findUnique({ 
        where: { email } 
      });
      
      if (!user) {
        return res.status(401).json({ 
          error: 'Authentication failed',
          message: 'Invalid email or password' 
        });
      }

      // Verify password
      const isValidPassword = await bcrypt.compare(password, user.password);
      if (!isValidPassword) {
        return res.status(401).json({ 
          error: 'Authentication failed',
          message: 'Invalid email or password' 
        });
      }

      // Create JWT token
      const token = jwt.sign(
        { 
          userId: user.id, 
          email: user.email, 
          role: user.role 
        },
        process.env.JWT_SECRET,
        { expiresIn: '24h' }
      );

      // Set session for views
      if (req.session) {
        req.session.userId = user.id;
        req.session.userEmail = user.email;
        req.session.userRole = user.role;
        req.session.userName = user.name;
      }

      res.json({ 
        message: 'Login successful', 
        token,
        user: { 
          id: user.id, 
          email: user.email, 
          name: user.name, 
          role: user.role 
        }
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ 
        error: 'Login failed',
        message: 'An error occurred during login' 
      });
    }
  }

  async logout(req, res) {
    try {
      if (req.session) {
        req.session.destroy();
      }
      
      res.json({ 
        message: 'Logout successful' 
      });
    } catch (error) {
      console.error('Logout error:', error);
      res.status(500).json({ 
        error: 'Logout failed',
        message: 'An error occurred during logout' 
      });
    }
  }

  async getCurrentUser(req, res) {
    try {
      if (!req.user) {
        return res.status(401).json({ 
          error: 'Unauthorized',
          message: 'Not authenticated' 
        });
      }

      const user = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { 
          id: true, 
          email: true, 
          name: true, 
          role: true, 
          createdAt: true 
        }
      });

      if (!user) {
        return res.status(404).json({ 
          error: 'Not found',
          message: 'User not found' 
        });
      }

      res.json({ user });
    } catch (error) {
      console.error('Get user error:', error);
      res.status(500).json({ 
        error: 'Failed to get user',
        message: 'An error occurred while fetching user data' 
      });
    }
  }
}

module.exports = new AuthController();