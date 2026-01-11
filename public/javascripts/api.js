// API Client for Job Portal

const API_BASE_URL = window.location.origin;

class JobPortalAPI {
    constructor() {
        this.token = localStorage.getItem('jwt_token');
    }

    setToken(token) {
        this.token = token;
        localStorage.setItem('jwt_token', token);
    }

    clearToken() {
        this.token = null;
        localStorage.removeItem('jwt_token');
    }

    async request(endpoint, options = {}) {
        const url = `${API_BASE_URL}${endpoint}`;
        
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers
        };

        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }

        const config = {
            ...options,
            headers
        };

        try {
            const response = await fetch(url, config);
            
            if (response.status === 401) {
                // Token expired or invalid
                this.clearToken();
                window.location.href = '/auth/login';
                throw new Error('Authentication required');
            }

            if (response.status === 403) {
                throw new Error('You do not have permission to perform this action');
            }

            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.message || 'An error occurred');
            }

            return data;
        } catch (error) {
            console.error('API Request Error:', error);
            throw error;
        }
    }

    // Auth endpoints
    async register(userData) {
        return this.request('/api/auth/register', {
            method: 'POST',
            body: JSON.stringify(userData)
        });
    }

    async login(credentials) {
        const data = await this.request('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify(credentials)
        });
        
        if (data.token) {
            this.setToken(data.token);
        }
        
        return data;
    }

    async logout() {
        await this.request('/api/auth/logout', {
            method: 'POST'
        });
        this.clearToken();
    }

    async getCurrentUser() {
        return this.request('/api/auth/me');
    }

    // Vacancy endpoints
    async getVacancies(params = {}) {
        const queryString = new URLSearchParams(params).toString();
        return this.request(`/api/vacancies?${queryString}`);
    }

    async getVacancyById(id) {
        return this.request(`/api/vacancies/${id}`);
    }

    async createVacancy(vacancyData) {
        return this.request('/api/vacancies', {
            method: 'POST',
            body: JSON.stringify(vacancyData)
        });
    }

    async updateVacancy(id, vacancyData) {
        return this.request(`/api/vacancies/${id}`, {
            method: 'PUT',
            body: JSON.stringify(vacancyData)
        });
    }

    async deleteVacancy(id) {
        return this.request(`/api/vacancies/${id}`, {
            method: 'DELETE'
        });
    }

    // Member endpoints
    async getMyApplications() {
        return this.request('/api/member/applications');
    }

    async applyToJob(applicationData) {
        return this.request('/api/member/applications', {
            method: 'POST',
            body: JSON.stringify(applicationData)
        });
    }

    async updateApplication(id, applicationData) {
        return this.request(`/api/member/applications/${id}`, {
            method: 'PUT',
            body: JSON.stringify(applicationData)
        });
    }

    async cancelApplication(id) {
        return this.request(`/api/member/applications/${id}`, {
            method: 'DELETE'
        });
    }

    async getMyProfile() {
        return this.request('/api/member/profile');
    }

    async updateProfile(profileData) {
        return this.request('/api/member/profile', {
            method: 'PUT',
            body: JSON.stringify(profileData)
        });
    }

    // Admin endpoints
    async getAllUsers(params = {}) {
        const queryString = new URLSearchParams(params).toString();
        return this.request(`/api/admin/users?${queryString}`);
    }

    async getUserById(id) {
        return this.request(`/api/admin/users/${id}`);
    }

    async createUser(userData) {
        return this.request('/api/admin/users', {
            method: 'POST',
            body: JSON.stringify(userData)
        });
    }

    async updateUser(id, userData) {
        return this.request(`/api/admin/users/${id}`, {
            method: 'PUT',
            body: JSON.stringify(userData)
        });
    }

    async deleteUser(id) {
        return this.request(`/api/admin/users/${id}`, {
            method: 'DELETE'
        });
    }

    async getAllApplications(params = {}) {
        const queryString = new URLSearchParams(params).toString();
        return this.request(`/api/admin/applications?${queryString}`);
    }

    async updateApplicationStatus(id, status) {
        return this.request(`/api/admin/applications/${id}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status })
        });
    }

    async getDashboardStats() {
        return this.request('/api/admin/dashboard');
    }

    // Public endpoints
    async getPublicVacancies() {
        return this.request('/api/vacancies');
    }

    // File upload helper
    async uploadFile(file, endpoint = '/api/upload') {
        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${this.token}`
            },
            body: formData
        });

        return response.json();
    }
}

// Create global instance
window.JobPortalAPI = new JobPortalAPI();

// Utility functions
window.apiUtils = {
    formatDate(dateString) {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    },

    formatCurrency(amount, currency = 'USD') {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency
        }).format(amount);
    },

    truncateText(text, maxLength = 100) {
        if (text.length <= maxLength) return text;
        return text.substring(0, maxLength) + '...';
    },

    showToast(message, type = 'success') {
        // Create toast element
        const toast = document.createElement('div');
        toast.className = `toast align-items-center text-white bg-${type} border-0`;
        toast.setAttribute('role', 'alert');
        toast.setAttribute('aria-live', 'assertive');
        toast.setAttribute('aria-atomic', 'true');

        toast.innerHTML = `
            <div class="d-flex">
                <div class="toast-body">
                    <i class="fas fa-${type === 'success' ? 'check-circle' : 'exclamation-circle'} me-2"></i>
                    ${message}
                </div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
            </div>
        `;

        // Add to container
        const container = document.getElementById('toastContainer') || createToastContainer();
        container.appendChild(toast);

        // Initialize and show
        const bsToast = new bootstrap.Toast(toast);
        bsToast.show();

        // Remove after hide
        toast.addEventListener('hidden.bs.toast', () => {
            toast.remove();
        });

        function createToastContainer() {
            const container = document.createElement('div');
            container.id = 'toastContainer';
            container.className = 'toast-container position-fixed top-0 end-0 p-3';
            container.style.zIndex = '1060';
            document.body.appendChild(container);
            return container;
        }
    },

    confirmDialog(message, callback) {
        if (confirm(message)) {
            callback();
        }
    }
};

// Auto-attach API to forms
document.addEventListener('DOMContentLoaded', function() {
    // Handle API form submissions
    document.querySelectorAll('[data-api-form]').forEach(form => {
        form.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const button = this.querySelector('[type="submit"]');
            const originalText = button.innerHTML;
            button.disabled = true;
            button.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Processing...';
            
            try {
                const formData = new FormData(this);
                const data = Object.fromEntries(formData.entries());
                const endpoint = this.getAttribute('data-endpoint');
                const method = this.getAttribute('data-method') || 'POST';
                
                const api = window.JobPortalAPI;
                const result = await api.request(endpoint, {
                    method: method,
                    body: JSON.stringify(data)
                });
                
                window.apiUtils.showToast(result.message || 'Operation successful', 'success');
                
                // Redirect if specified
                const redirect = this.getAttribute('data-redirect');
                if (redirect) {
                    setTimeout(() => {
                        window.location.href = redirect;
                    }, 1500);
                }
                
                // Reset form if needed
                if (this.hasAttribute('data-reset')) {
                    this.reset();
                }
                
            } catch (error) {
                window.apiUtils.showToast(error.message, 'danger');
            } finally {
                button.disabled = false;
                button.innerHTML = originalText;
            }
        });
    });

    // Auto-login check
    const token = localStorage.getItem('jwt_token');
    if (token && !window.location.pathname.includes('/auth/')) {
        // Verify token is still valid
        const api = window.JobPortalAPI;
        api.setToken(token);
        
        // Optional: fetch user data
        api.getCurrentUser().catch(() => {
            api.clearToken();
        });
    }
});