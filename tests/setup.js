// Test setup file for Jest
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Mock environment variables
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.SESSION_SECRET = 'test-session-secret';

// Global test setup
beforeAll(async () => {
  // Setup test database if needed
});

afterAll(async () => {
  // Cleanup test database if needed
});

// Global test teardown
afterEach(async () => {
  // Reset mocks and clear database
});

// Test utilities
global.testUtils = {
  createTestUser: async (prisma, userData = {}) => {
    const defaultData = {
      email: `test${Date.now()}@example.com`,
      password: await bcrypt.hash('password123', 10),
      name: 'Test User',
      role: 'MEMBER',
      ...userData
    };
    
    return prisma.user.create({
      data: defaultData
    });
  },

  createTestAdmin: async (prisma, adminData = {}) => {
    const defaultData = {
      email: `admin${Date.now()}@example.com`,
      password: await bcrypt.hash('admin123', 10),
      name: 'Test Admin',
      role: 'ADMIN',
      ...adminData
    };
    
    return prisma.user.create({
      data: defaultData
    });
  },

  createTestVacancy: async (prisma, vacancyData = {}) => {
    const defaultData = {
      title: 'Test Vacancy',
      company: 'Test Company',
      location: 'Test Location',
      description: 'Test description',
      requirements: 'Test requirements',
      isActive: true,
      ...vacancyData
    };
    
    return prisma.vacancy.create({
      data: defaultData
    });
  },

  createTestApplication: async (prisma, applicationData) => {
    return prisma.application.create({
      data: applicationData
    });
  },

  generateAuthToken: (user) => {
    return jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: user.role
      },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
  },

  wait: (ms) => new Promise(resolve => setTimeout(resolve, ms))
};

// Mock Prisma Client for testing
jest.mock('@prisma/client', () => {
  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn()
    },
    vacancy: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn()
    },
    application: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn()
    },
    $disconnect: jest.fn()
  };

  return {
    PrismaClient: jest.fn(() => mockPrisma)
  };
});

// Mock bcrypt
jest.mock('bcryptjs', () => ({
  hash: jest.fn().mockResolvedValue('hashed_password'),
  compare: jest.fn().mockResolvedValue(true)
}));

// Mock JWT
jest.mock('jsonwebtoken', () => ({
  sign: jest.fn().mockReturnValue('mock_token'),
  verify: jest.fn().mockReturnValue({ userId: 1, email: 'test@example.com', role: 'MEMBER' })
}));