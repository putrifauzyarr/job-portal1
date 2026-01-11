// Authentication utility functions

class AuthManager {
    constructor() {
        this.api = window.JobPortalAPI;
        this.init();
    }

    init() {
        this.checkAuthStatus();
        this.setupEventListeners();
    }

    checkAuthStatus() {
        const token = localStorage.getItem('jwt_token');
        const user = this.getCurrentUser();
        
        if (token && user) {
            this.updateUIForLoggedInUser(user);
        } else {
            this.updateUIForGuest();
        }
    }

    getCurrentUser() {
        try {
            const userStr = localStorage.getItem('user');
            return userStr ? JSON.parse(userStr) : null;
        } catch (error) {
            return null;
        }
    }

    setCurrentUser(user) {
        localStorage.setItem('user', JSON.stringify(user));
    }

    clearCurrentUser() {
        localStorage.removeItem('user');
    }

    async login(email, password) {
        try {
            const data = await this.api.login({ email, password });
            
            if (data.user) {
                this.setCurrentUser(data.user);
                this.updateUIForLoggedInUser(data.user);
                window.apiUtils.showToast('Login successful!', 'success');
                return data;
            }
        } catch (error) {
            window.apiUtils.showToast(error.message || 'Login failed', 'danger');
            throw error;
        }
    }

    async register(userData) {
        try {
            const data = await this.api.register(userData);
            window.apiUtils.showToast('Registration successful!', 'success');
            return data;
        } catch (error) {
            window.apiUtils.showToast(error.message || 'Registration failed', 'danger');
            throw error;
        }
    }

    async logout() {
        try {
            await this.api.logout();
            this.clearCurrentUser();
            this.updateUIForGuest();
            window.apiUtils.showToast('Logged out successfully', 'success');
            window.location.href = '/';
        } catch (error) {
            window.apiUtils.showToast(error.message || 'Logout failed', 'danger');
        }
    }

    updateUIForLoggedInUser(user) {
        // Update navbar
        const authLinks = document.getElementById('authLinks');
        const userMenu = document.getElementById('userMenu');
        
        if (authLinks) authLinks.style.display = 'none';
        if (userMenu) {
            userMenu.style.display = 'block';
            
            const userName = userMenu.querySelector('.user-name');
            const userEmail = userMenu.querySelector('.user-email');
            const userRole = userMenu.querySelector('.user-role');
            
            if (userName) userName.textContent = user.name;
            if (userEmail) userEmail.textContent = user.email;
            if (userRole) {
                userRole.textContent = user.role;
                userRole.className = `badge bg-${user.role === 'ADMIN' ? 'danger' : 'success'}`;
            }
        }

        // Update protected content
        document.querySelectorAll('.guest-only').forEach(el => {
            el.style.display = 'none';
        });
        
        document.querySelectorAll('.member-only').forEach(el => {
            if (user.role === 'MEMBER') {
                el.style.display = '';
            } else {
                el.style.display = 'none';
            }
        });
        
        document.querySelectorAll('.admin-only').forEach(el => {
            if (user.role === 'ADMIN') {
                el.style.display = '';
            } else {
                el.style.display = 'none';
            }
        });
    }

    updateUIForGuest() {
        // Update navbar
        const authLinks = document.getElementById('authLinks');
        const userMenu = document.getElementById('userMenu');
        
        if (authLinks) authLinks.style.display = 'block';
        if (userMenu) userMenu.style.display = 'none';

        // Update protected content
        document.querySelectorAll('.guest-only').forEach(el => {
            el.style.display = '';
        });
        
        document.querySelectorAll('.member-only, .admin-only').forEach(el => {
            el.style.display = 'none';
        });

        // Protect authenticated routes
        if (window.location.pathname.includes('/admin') || 
            window.location.pathname.includes('/profile') ||
            window.location.pathname.includes('/applications')) {
            window.location.href = '/auth/login?redirect=' + encodeURIComponent(window.location.pathname);
        }
    }

    setupEventListeners() {
        // Login form handler
        const loginForm = document.getElementById('loginForm');
        if (loginForm) {
            loginForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                
                const email = loginForm.querySelector('#email').value;
                const password = loginForm.querySelector('#password').value;
                const button = loginForm.querySelector('[type="submit"]');
                
                const originalText = button.innerHTML;
                button.disabled = true;
                button.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Signing in...';
                
                try {
                    await this.login(email, password);
                    
                    // Redirect
                    const redirect = new URLSearchParams(window.location.search).get('redirect') || '/';
                    setTimeout(() => {
                        window.location.href = redirect;
                    }, 1000);
                    
                } catch (error) {
                    console.error('Login error:', error);
                } finally {
                    button.disabled = false;
                    button.innerHTML = originalText;
                }
            });
        }

        // Register form handler
        const registerForm = document.getElementById('registerForm');
        if (registerForm) {
            registerForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                
                const name = registerForm.querySelector('#name').value;
                const email = registerForm.querySelector('#email').value;
                const password = registerForm.querySelector('#password').value;
                const confirmPassword = registerForm.querySelector('#confirmPassword').value;
                const button = registerForm.querySelector('[type="submit"]');
                
                // Validation
                if (password !== confirmPassword) {
                    window.apiUtils.showToast('Passwords do not match', 'danger');
                    return;
                }
                
                if (password.length < 6) {
                    window.apiUtils.showToast('Password must be at least 6 characters', 'danger');
                    return;
                }
                
                const originalText = button.innerHTML;
                button.disabled = true;
                button.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Creating account...';
                
                try {
                    await this.register({ name, email, password });
                    
                    // Auto login after registration
                    setTimeout(async () => {
                        try {
                            await this.login(email, password);
                            window.location.href = '/';
                        } catch (error) {
                            window.location.href = '/auth/login';
                        }
                    }, 1500);
                    
                } catch (error) {
                    console.error('Registration error:', error);
                } finally {
                    button.disabled = false;
                    button.innerHTML = originalText;
                }
            });
        }

        // Logout button
        document.querySelectorAll('.logout-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                this.logout();
            });
        });

        // Password visibility toggle
        document.querySelectorAll('.toggle-password').forEach(toggle => {
            toggle.addEventListener('click', function() {
                const input = this.parentElement.querySelector('input');
                const icon = this.querySelector('i');
                
                if (input.type === 'password') {
                    input.type = 'text';
                    icon.classList.remove('fa-eye');
                    icon.classList.add('fa-eye-slash');
                } else {
                    input.type = 'password';
                    icon.classList.remove('fa-eye-slash');
                    icon.classList.add('fa-eye');
                }
            });
        });
    }

    // Token management
    getToken() {
        return localStorage.getItem('jwt_token');
    }

    isAuthenticated() {
        return !!this.getToken();
    }

    hasRole(role) {
        const user = this.getCurrentUser();
        return user && user.role === role;
    }

    isAdmin() {
        return this.hasRole('ADMIN');
    }

    isMember() {
        return this.hasRole('MEMBER');
    }

    // Route protection
    requireAuth(role) {
        if (!this.isAuthenticated()) {
            window.location.href = '/auth/login?redirect=' + encodeURIComponent(window.location.pathname);
            return false;
        }
        
        if (role && !this.hasRole(role)) {
            window.apiUtils.showToast('You do not have permission to access this page', 'danger');
            window.location.href = '/';
            return false;
        }
        
        return true;
    }
}

// Initialize auth manager when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.AuthManager = new AuthManager();
});

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
    module.exports = AuthManager;
}