/**
 * Reusable License Manager for Gumroad Verification (Chrome Extension)
 */
class LicenseManager {
  constructor(productPermalink) {
    this.productPermalink = productPermalink;
    this.apiUrl = 'https://api.gumroad.com/v2/licenses/verify';
  }

  /**
   * Verifies the license key with Gumroad's API.
   * @param {string} licenseKey 
   * @param {boolean} incrementUses
   * @returns {Promise<{success: boolean, message: string, data?: object}>}
   */
  async verifyLicense(licenseKey, incrementUses = true) {
    if (!licenseKey || licenseKey.trim() === '') {
      return { success: false, message: 'License key cannot be empty.' };
    }

    try {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          product_permalink: this.productPermalink,
          license_key: licenseKey.trim(),
          increment_uses_count: incrementUses
        })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        // Client-side enforcement of single device limit
        if (incrementUses && data.uses > 1) {
          return { success: false, message: 'This license key is already active on another device.' };
        }

        const purchase = data.purchase;
        const isRefunded = purchase.refunded || purchase.chargebacked;
        const isSubscriptionEnded = purchase.subscription_ended_at && new Date(purchase.subscription_ended_at) < new Date();
        const isSubscriptionFailed = purchase.subscription_failed_at;

        if (isRefunded || isSubscriptionEnded || isSubscriptionFailed) {
          return { success: false, message: 'This license has expired, been refunded, or cancelled.' };
        }

        const isCancelled = purchase.subscription_cancelled_at || purchase.subscription_failed_at;
        
        const licenseInfo = {
          isValid: true,
          key: licenseKey,
          verifiedAt: Date.now(),
          email: purchase.email,
          createdAt: purchase.created_at,
          subscription: purchase.subscription_id ? true : false,
          cancelled: !!isCancelled
        };

        await chrome.storage.local.set({ license_info: licenseInfo });
        return { success: true, message: 'License verified successfully!', data: licenseInfo };
      } else {
        const errorMsg = data.message || 'Verification failed. Please check your key.';
        return { success: false, message: errorMsg };
      }
    } catch (error) {
      console.error('Gumroad verification error:', error);
      return { success: false, isNetworkError: true, message: 'Network error. Please try again later.' };
    }
  }

  /**
   * Checks if the locally stored license is valid.
   * @returns {Promise<boolean>}
   */
  async checkLicenseStatus() {
    return new Promise((resolve) => {
      chrome.storage.local.get(['license_info'], async (result) => {
        const info = result.license_info;
        if (!info || !info.isValid) {
          resolve(false);
          return;
        }

        const oneDay = 24 * 60 * 60 * 1000;
        if (Date.now() - info.verifiedAt > oneDay) {
          const check = await this.verifyLicense(info.key, false);
          if (!check.success && check.isNetworkError) {
            resolve(true); // Keep active on network issues
          } else {
            resolve(check.success);
          }
        } else {
          resolve(true);
        }
      });
    });
  }

  /**
   * Deactivates/removes the license locally.
   */
  async deactivateLicense() {
    await chrome.storage.local.remove(['license_info']);
    return { success: true, message: 'License deactivated locally.' };
  }
}

window.LicenseManager = LicenseManager;
