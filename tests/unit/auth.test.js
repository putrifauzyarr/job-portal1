const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const AuthController = require('../../controllers/AuthController');
const { authenticateToken, authorizeRole } = require('../../middleware/auth');

// Mock dependencies
jest.mock('../../prisma/client');
jest.mock('bcryptjs');
jest.mock('jsonwebtoken');

const prisma = require('../../prisma/client');

describe('AuthController Unit Tests', () => {
  let mockReq;
  let mockRes;
  let mockNext;

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();

    // Mock request, response, and next function
    mockReq = {
      body: {},
      session: {},
      user: null
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      redirect: jest.fn()
    };

    mockNext = jest.fn();
  });

  describe('register', () => {
    it('should register a new user successfully', async () => {
      const userData = {
        email: 'test@example.com',
        password: 'password123',
        name: 'Test User'
      };

      mockReq.body = userData;

      // Mock database responses
      prisma.user.findUnique.mockResolvedValue(null); // User doesn't exist
      bcrypt.hash.mockResolvedValue('hashed_password');
      prisma.user.create.mockResolvedValue({
        id: 1,
        email: userData.email,
        name: userData.name,
        role: 'MEMBER'
      });

      jwt.sign.mockReturnValue('mock_jwt_token');

      await AuthController.register(mockReq, mockRes);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: userData.email }
      });

      expect(bcrypt.hash).toHaveBeenCalledWith(userData.password, 10);

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: {
          email: userData.email,
          password: 'hashed_password',
          name: userData.name,
          role: 'MEMBER'
        }
      });

      expect(jwt.sign).toHaveBeenCalledWith(
        {
          userId: 1,
          email: userData.email,
          role: 'MEMBER'
        },
        process.env.JWT_SECRET,
        { expiresIn: '24h' }
      );

      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith({
        message: 'Registration successful',
        token: 'mock_jwt_token',
        user: {
          id: 1,
          email: userData.email,
          name: userData.name,
          role: 'MEMBER'
        }
      });
    });

    it('should return error if user already exists', async () => {
      const userData = {
        email: 'existing@example.com',
        password: 'password123',
        name: 'Existing User'
      };

      mockReq.body = userData;

      // Mock existing user
      prisma.user.findUnique.mockResolvedValue({
        id: 1,
        email: userData.email
      });

      await AuthController.register(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Registration failed',
        message: 'Email already registered'
      });
    });

    it('should validate required fields', async () => {
      const invalidData = {
        email: 'test@example.com'
        // Missing password and name
      };

      mockReq.body = invalidData;

      await AuthController.register(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Validation error',
        message: 'Email, password, and name are required'
      });
    });

    it('should validate password length', async () => {
      const invalidData = {
        email: 'test@example.com',
        password: '123',
        name: 'Test User'
      };

      mockReq.body = invalidData;

      await AuthController.register(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Validation error',
        message: 'Password must be at least 6 characters long'
      });
    });

    it('should handle database errors', async () => {
      const userData = {
        email: 'test@example.com',
        password: 'password123',
        name: 'Test User'
      };

      mockReq.body = userData;

      prisma.user.findUnique.mockRejectedValue(new Error('Database error'));

      await AuthController.register(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Registration failed',
        message: 'An error occurred during registration'
      });
    });
  });

  describe('login', () => {
    it('should login user successfully', async () => {
      const credentials = {
        email: 'test@example.com',
        password: 'password123'
      };

      mockReq.body = credentials;

      const mockUser = {
        id: 1,
        email: credentials.email,
        password: 'hashed_password',
        name: 'Test User',
        role: 'MEMBER'
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);
      bcrypt.compare.mockResolvedValue(true);
      jwt.sign.mockReturnValue('mock_jwt_token');

      await AuthController.login(mockReq, mockRes);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: credentials.email }
      });

      expect(bcrypt.compare).toHaveBeenCalledWith(
        credentials.password,
        mockUser.password
      );

      expect(jwt.sign).toHaveBeenCalledWith(
        {
          userId: mockUser.id,
          email: mockUser.email,
          role: mockUser.role
        },
        process.env.JWT_SECRET,
        { expiresIn: '24h' }
      );

      expect(mockReq.session.userId).toBe(mockUser.id);
      expect(mockReq.session.userEmail).toBe(mockUser.email);
      expect(mockReq.session.userRole).toBe(mockUser.role);
      expect(mockReq.session.userName).toBe(mockUser.name);

      expect(mockRes.json).toHaveBeenCalledWith({
        message: 'Login successful',
        token: 'mock_jwt_token',
        user: {
          id: mockUser.id,
          email: mockUser.email,
          name: mockUser.name,
          role: mockUser.role
        }
      });
    });

    it('should return error for invalid credentials', async () => {
      const credentials = {
        email: 'test@example.com',
        password: 'wrongpassword'
      };

      mockReq.body = credentials;

      const mockUser = {
        id: 1,
        email: credentials.email,
        password: 'hashed_password',
        name: 'Test User',
        role: 'MEMBER'
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);
      bcrypt.compare.mockResolvedValue(false);

      await AuthController.login(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Authentication failed',
        message: 'Invalid email or password'
      });
    });

    it('should return error for non-existent user', async () => {
      const credentials = {
        email: 'nonexistent@example.com',
        password: 'password123'
      };

      mockReq.body = credentials;
      prisma.user.findUnique.mockResolvedValue(null);

      await AuthController.login(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Authentication failed',
        message: 'Invalid email or password'
      });
    });

    it('should validate required fields', async () => {
      const invalidCredentials = {
        email: 'test@example.com'
        // Missing password
      };

      mockReq.body = invalidCredentials;

      await AuthController.login(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Validation error',
        message: 'Email and password are required'
      });
    });
  });

  describe('logout', () => {
    it('should logout user successfully', async () => {
      mockReq.session = {
        destroy: jest.fn((callback) => callback())
      };

      await AuthController.logout(mockReq, mockRes);

      expect(mockReq.session.destroy).toHaveBeenCalled();
      expect(mockRes.json).toHaveBeenCalledWith({
        message: 'Logout successful'
      });
    });

    it('should handle logout errors', async () => {
      mockReq.session = {
        destroy: jest.fn((callback) => callback(new Error('Session error')))
      };

      await AuthController.logout(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Logout failed',
        message: 'An error occurred during logout'
      });
    });
  });

  describe('getCurrentUser', () => {
    it('should return current user info', async () => {
      mockReq.user = {
        userId: 1,
        email: 'test@example.com',
        name: 'Test User',
        role: 'MEMBER'
      };

      const mockUser = {
        id: 1,
        email: 'test@example.com',
        name: 'Test User',
        role: 'MEMBER',
        createdAt: new Date()
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);

      await AuthController.getCurrentUser(mockReq, mockRes);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: mockReq.user.userId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true
        }
      });

      expect(mockRes.json).toHaveBeenCalledWith({
        user: mockUser
      });
    });

    it('should return error if not authenticated', async () => {
      mockReq.user = null;

      await AuthController.getCurrentUser(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Unauthorized',
        message: 'Not authenticated'
      });
    });

    it('should return error if user not found', async () => {
      mockReq.user = {
        userId: 999,
        email: 'deleted@example.com'
      };

      prisma.user.findUnique.mockResolvedValue(null);

      await AuthController.getCurrentUser(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Not found',
        message: 'User not found'
      });
    });
  });
});

describe('Auth Middleware Unit Tests', () => {
  let mockReq;
  let mockRes;
  let mockNext;

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockReq = {
      headers: {},
      user: null
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };

    mockNext = jest.fn();
  });

  describe('authenticateToken', () => {
    it('should authenticate valid token', async () => {
      const mockToken = 'valid_token';
      const decodedUser = {
        userId: 1,
        email: 'test@example.com',
        role: 'MEMBER'
      };

      mockReq.headers.authorization = `Bearer ${mockToken}`;
      
      jwt.verify.mockImplementation((token, secret, callback) => {
        callback(null, decodedUser);
      });

      const mockUser = {
        id: 1,
        email: 'test@example.com',
        name: 'Test User',
        role: 'MEMBER'
      };

      prisma.user.findUnique.mockResolvedValue(mockUser);

      await authenticateToken(mockReq, mockRes, mockNext);

      expect(jwt.verify).toHaveBeenCalledWith(
        mockToken,
        process.env.JWT_SECRET,
        expect.any(Function)
      );

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: decodedUser.userId },
        select: { id: true, email: true, name: true, role: true }
      });

      expect(mockReq.user).toEqual({
        userId: mockUser.id,
        email: mockUser.email,
        name: mockUser.name,
        role: mockUser.role
      });

      expect(mockNext).toHaveBeenCalled();
    });

    it('should reject request without token', async () => {
      await authenticateToken(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Access token required',
        message: 'Please provide a valid JWT token in the Authorization header'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should reject invalid token', async () => {
      mockReq.headers.authorization = 'Bearer invalid_token';
      
      jwt.verify.mockImplementation((token, secret, callback) => {
        callback(new jwt.JsonWebTokenError('Invalid token'), null);
      });

      await authenticateToken(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Invalid token',
        message: 'Token is malformed or invalid'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should reject expired token', async () => {
      mockReq.headers.authorization = 'Bearer expired_token';
      
      jwt.verify.mockImplementation((token, secret, callback) => {
        callback(new jwt.TokenExpiredError('Token expired'), null);
      });

      await authenticateToken(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Token expired',
        message: 'Token has expired. Please login again'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should reject if user no longer exists', async () => {
      const mockToken = 'valid_token';
      const decodedUser = {
        userId: 999,
        email: 'deleted@example.com'
      };

      mockReq.headers.authorization = `Bearer ${mockToken}`;
      
      jwt.verify.mockImplementation((token, secret, callback) => {
        callback(null, decodedUser);
      });

      prisma.user.findUnique.mockResolvedValue(null);

      await authenticateToken(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Invalid token',
        message: 'User account no longer exists'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should handle unexpected errors', async () => {
      mockReq.headers.authorization = 'Bearer some_token';
      
      jwt.verify.mockImplementation((token, secret, callback) => {
        callback(new Error('Unexpected error'), null);
      });

      await authenticateToken(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Authentication failed',
        message: 'An error occurred during authentication'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('authorizeRole', () => {
    it('should allow access for authorized role', () => {
      mockReq.user = {
        userId: 1,
        role: 'ADMIN'
      };

      const middleware = authorizeRole('ADMIN', 'MEMBER');
      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should reject unauthorized role', () => {
      mockReq.user = {
        userId: 1,
        role: 'MEMBER'
      };

      const middleware = authorizeRole('ADMIN');
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'You don\'t have permission to access this resource. Required roles: ADMIN'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should reject if user not authenticated', () => {
      mockReq.user = null;

      const middleware = authorizeRole('ADMIN');
      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Unauthorized',
        message: 'Authentication required'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should allow multiple roles', () => {
      mockReq.user = {
        userId: 1,
        role: 'MEMBER'
      };

      const middleware = authorizeRole('ADMIN', 'MEMBER');
      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });
  });
});

describe('Password Hashing Tests', () => {
  it('should hash password correctly', async () => {
    const password = 'testpassword123';
    const hash = await bcrypt.hash(password, 10);
    
    expect(hash).toBeDefined();
    expect(hash).not.toBe(password);
    expect(typeof hash).toBe('string');
    expect(hash.length).toBeGreaterThan(0);
  });

  it('should compare password correctly', async () => {
    const password = 'testpassword123';
    const hash = await bcrypt.hash(password, 10);
    const isValid = await bcrypt.compare(password, hash);
    
    expect(isValid).toBe(true);
  });

  it('should reject incorrect password', async () => {
    const password = 'testpassword123';
    const wrongPassword = 'wrongpassword';
    const hash = await bcrypt.hash(password, 10);
    const isValid = await bcrypt.compare(wrongPassword, hash);
    
    expect(isValid).toBe(false);
  });
});

describe('JWT Token Tests', () => {
  const secret = 'test_secret';
  const payload = {
    userId: 1,
    email: 'test@example.com',
    role: 'MEMBER'
  };

  it('should generate valid token', () => {
    const token = jwt.sign(payload, secret, { expiresIn: '1h' });
    
    expect(token).toBeDefined();
    expect(typeof token).toBe('string');
    
    const decoded = jwt.verify(token, secret);
    expect(decoded.userId).toBe(payload.userId);
    expect(decoded.email).toBe(payload.email);
    expect(decoded.role).toBe(payload.role);
  });

  it('should include expiration in token', () => {
    const token = jwt.sign(payload, secret, { expiresIn: '1h' });
    const decoded = jwt.decode(token);
    
    expect(decoded).toHaveProperty('exp');
    expect(decoded).toHaveProperty('iat');
  });

  it('should reject invalid signature', () => {
    const token = jwt.sign(payload, secret);
    
    expect(() => {
      jwt.verify(token, 'wrong_secret');
    }).toThrow(jwt.JsonWebTokenError);
  });

  it('should reject expired token', () => {
    const token = jwt.sign(payload, secret, { expiresIn: '-1h' });
    
    expect(() => {
      jwt.verify(token, secret);
    }).toThrow(jwt.TokenExpiredError);
  });
});

describe('Session Management Tests', () => {
  it('should set session properties on login', async () => {
    const mockReq = {
      body: {
        email: 'test@example.com',
        password: 'password123'
      },
      session: {}
    };

    const mockRes = {
      json: jest.fn()
    };

    const mockUser = {
      id: 1,
      email: 'test@example.com',
      name: 'Test User',
      role: 'MEMBER'
    };

    prisma.user.findUnique.mockResolvedValue(mockUser);
    bcrypt.compare.mockResolvedValue(true);
    jwt.sign.mockReturnValue('mock_token');

    await AuthController.login(mockReq, mockRes);

    expect(mockReq.session.userId).toBe(mockUser.id);
    expect(mockReq.session.userEmail).toBe(mockUser.email);
    expect(mockReq.session.userName).toBe(mockUser.name);
    expect(mockReq.session.userRole).toBe(mockUser.role);
  });

  it('should clear session on logout', async () => {
    const mockReq = {
      session: {
        destroy: jest.fn((callback) => callback())
      }
    };

    const mockRes = {
      json: jest.fn()
    };

    await AuthController.logout(mockReq, mockRes);

    expect(mockReq.session.destroy).toHaveBeenCalled();
  });

  it('should not set session if req.session is undefined', async () => {
    const mockReq = {
      body: {
        email: 'test@example.com',
        password: 'password123'
      }
      // No session property
    };

    const mockRes = {
      json: jest.fn()
    };

    const mockUser = {
      id: 1,
      email: 'test@example.com',
      name: 'Test User',
      role: 'MEMBER'
    };

    prisma.user.findUnique.mockResolvedValue(mockUser);
    bcrypt.compare.mockResolvedValue(true);
    jwt.sign.mockReturnValue('mock_token');

    await AuthController.login(mockReq, mockRes);

    // Should not throw error even without session
    expect(mockRes.json).toHaveBeenCalled();
  });
});