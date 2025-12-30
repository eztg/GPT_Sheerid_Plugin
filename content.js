// Content Script - 页面加载时立即执行

(function() {
  const currentUrl = window.location.href;
  
  // 检查插件是否启用
  async function isPluginEnabled() {
    const stored = await chrome.storage.local.get(['pluginEnabled']);
    return stored.pluginEnabled !== false; // 默认开启
  }
  
  // 在 veterans-claim 页面：获取 program_id 并跳转到 SheerID
  if (window.location.pathname.includes('veterans-claim')) {
    console.log('[SheerID] 检测到 veterans-claim 页面，等待页面加载...');
    
    let called = false;
    
    async function startVerification() {
      if (called) return;
      called = true;
      
      // 检查插件是否启用
      if (!await isPluginEnabled()) {
        console.log('[SheerID] 插件已关闭，跳过自动验证');
        return;
      }
      
      // 注意：不在这里检测 claim offer，因为 claim offer 只出现在 SheerID 认证界面
      
      console.log('[SheerID] 开始验证流程...');
      
      try {
        // 从存储获取 program_id，如果没有就用默认值
        const stored = await chrome.storage.local.get(['programId']);
        let programId = stored.programId || '690415d58971e73ca187d8c9';
        
        console.log('[SheerID] 使用 program_id:', programId);
        
        // 从页面提取 accessToken
        let accessToken = null;
        try {
          const html = document.documentElement.innerHTML;
          const match = html.match(/"accessToken"\s*:\s*"([^"]+)"/);
          if (match) {
            accessToken = match[1];
            console.log('[SheerID] 已获取 accessToken');
          }
        } catch (e) {
          console.log('[SheerID] 提取 accessToken 失败:', e);
        }
        
        if (!accessToken) {
          console.error('[SheerID] 未找到 accessToken，请确保已登录');
          alert('未找到登录信息，请确保已登录 ChatGPT');
          return;
        }
        
        // 调用 API
        const createResponse = await fetch('https://chatgpt.com/backend-api/veterans/create_verification', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer ' + accessToken
          },
          credentials: 'include',
          body: JSON.stringify({ program_id: programId })
        });
        
        console.log('[SheerID] API 响应状态:', createResponse.status);
        
        if (!createResponse.ok) {
          console.error('[SheerID] 创建 verification 失败:', createResponse.status);
          return;
        }
        
        const createData = await createResponse.json();
        const verificationId = createData.verification_id;
        
        console.log('[SheerID] 获取到 verification_id:', verificationId);
        
        if (!verificationId) {
          console.error('[SheerID] 未获取到 verification_id');
          return;
        }
        
        // 跳转到 SheerID 页面
        const sheerIdUrl = `https://services.sheerid.com/verify/${programId}/?verificationId=${verificationId}`;
        console.log('[SheerID] 跳转到:', sheerIdUrl);
        window.location.href = sheerIdUrl;
        
      } catch (err) {
        console.error('[SheerID] 出错:', err);
      }
    }
    
    // 等待页面加载后执行
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      setTimeout(startVerification, 100);
    } else {
      document.addEventListener('DOMContentLoaded', () => {
        setTimeout(startVerification, 100);
      });
    }
  }
  
  // 在 SheerID 页面
  if (currentUrl.includes('services.sheerid.com/verify/')) {
    console.log('[SheerID] 检测到 SheerID 验证页面...');
    
    let retrying = false;
    
    // 检测错误页面并自动重新生成验证链接
    async function checkForErrorAndRetry() {
      if (retrying) return false;
      
      // 检查插件是否启用
      if (!await isPluginEnabled()) {
        console.log('[SheerID] 插件已关闭，跳过错误检测');
        return false;
      }
      
      const pageText = document.body?.innerText || '';
      const pageHtml = document.body?.innerHTML || '';
      const pageTextLower = pageText.toLowerCase();
      
      // 先检测是否出现 claim offer（认证成功）
      if (pageTextLower.includes('claim your offer') || 
          pageTextLower.includes('领取优惠') ||
          pageTextLower.includes('claim offer')) {
        console.log('[SheerID] 检测到 "claim your offer" 或 "领取优惠"，自动关闭插件');
        await chrome.storage.local.set({ pluginEnabled: false });
        return true; // 停止后续操作
      }
      
      // 检测错误信息 - 使用更宽松的匹配（忽略大小写）
      const pageHtmlLower = pageHtml.toLowerCase();
      const hasError = 
          pageTextLower.includes('verification limit exceeded') || 
          pageTextLower.includes('we are unable to verify you') ||
          pageTextLower.includes('unable to verify') ||
          pageTextLower.includes('verification limit') ||
          pageTextLower.includes('too many attempts') ||
          pageTextLower.includes('try again later') ||
          pageTextLower.includes('limit exceeded') ||
          pageHtmlLower.includes('sid-error') ||
          pageHtmlLower.includes('error-message') ||
          pageHtmlLower.includes('class="error"') ||
          // 检测特定的错误容器
          document.querySelector('.sid-error-message') !== null ||
          document.querySelector('[class*="error"]') !== null;
      
      console.log('[SheerID] 错误检测结果:', hasError, '页面文本长度:', pageText.length);
      
      if (hasError) {
        retrying = true;
        console.log('[SheerID] 检测到验证错误，跳转回 veterans-claim 重新获取...');
        
        // 直接跳转回 veterans-claim，让那边重新走流程
        // 在 SheerID 页面无法调用 ChatGPT API（跨域限制）
        window.location.href = 'https://chatgpt.com/veterans-claim';
        return true;
      }
      
      return false;
    }
    
    async function autoFillSheerIdForm() {
      // 检查插件是否启用
      if (!await isPluginEnabled()) {
        console.log('[SheerID] 插件已关闭，跳过自动填充');
        return;
      }
      
      // 先检查是否是错误页面
      const isError = await checkForErrorAndRetry();
      if (isError) return;
      
      // 从存储获取填入数据
      const stored = await chrome.storage.local.get(['inputData', 'currentIndex', 'email']);
      
      if (!stored.inputData) {
        console.log('[SheerID] 没有保存的数据');
        return;
      }
      
      const lines = stored.inputData.trim().split('\n').filter(line => line.trim() && !line.startsWith('first|'));
      const idx = stored.currentIndex || 0;
      
      if (!lines[idx]) {
        console.log('[SheerID] 当前序号没有数据');
        return;
      }
      
      const parts = lines[idx].split('|');
      if (parts.length < 5) {
        console.log('[SheerID] 数据格式错误');
        return;
      }
      
      const [firstName, lastName, branch, dob, dod] = parts;
      const dobParts = dob.split('-');
      const dodParts = dod.split('-');
      
      const fillData = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        branch: branch.trim(),
        dobMonth: parseInt(dobParts[1]),
        dobDay: parseInt(dobParts[2]),
        dobYear: dobParts[0],
        dodMonth: parseInt(dodParts[1]),
        dodDay: parseInt(dodParts[2]),
        dodYear: dodParts[0],
        email: stored.email || ''
      };
      
      console.log('[SheerID] 自动填入数据:', fillData);
      
      // 等待表单加载
      await waitForForm();
      
      // 再次检查是否是错误页面（表单加载后可能显示错误）
      const isErrorAfterLoad = await checkForErrorAndRetry();
      if (isErrorAfterLoad) return;
      
      // 执行填入
      await fillSheerIdForm(fillData);
      
      // 更新序号和已使用列表
      const usedItem = `[${idx}] ${firstName} ${lastName}`;
      const usedStored = await chrome.storage.local.get(['usedItems']);
      const usedItems = usedStored.usedItems || [];
      usedItems.push(usedItem);
      await chrome.storage.local.set({ 
        usedItems,
        currentIndex: idx + 1 
      });
    }
    
    function waitForForm() {
      return new Promise((resolve) => {
        let attempts = 0;
        const maxAttempts = 100; // 10秒
        
        const check = () => {
          attempts++;
          const statusInput = document.getElementById('sid-military-status');
          const errorElement = document.body?.innerText?.includes('Verification Limit') || 
                              document.body?.innerText?.includes('unable to verify');
          
          if (statusInput) {
            resolve();
          } else if (errorElement || attempts >= maxAttempts) {
            resolve(); // 让后续逻辑处理错误
          } else {
            setTimeout(check, 100);
          }
        };
        check();
      });
    }
    
    async function fillSheerIdForm(data) {
      const monthNames = ['', 'January', 'February', 'March', 'April', 'May', 'June', 
                          'July', 'August', 'September', 'October', 'November', 'December'];
      
      const validBranches = ['Army', 'Air Force', 'Navy', 'Marine Corps', 'Coast Guard', 'Space Force'];
      
      function matchBranch(input) {
        const normalized = input.toUpperCase().replace(/^US\s+/, '').trim();
        for (const branch of validBranches) {
          if (branch.toUpperCase() === normalized || 
              branch.toUpperCase().includes(normalized) ||
              normalized.includes(branch.toUpperCase())) {
            return branch;
          }
        }
        if (normalized.includes('MARINE')) return 'Marine Corps';
        if (normalized.includes('ARMY')) return 'Army';
        if (normalized.includes('NAVY')) return 'Navy';
        if (normalized.includes('AIR') && normalized.includes('FORCE')) return 'Air Force';
        if (normalized.includes('COAST')) return 'Coast Guard';
        if (normalized.includes('SPACE')) return 'Space Force';
        return input;
      }
      
      function setInputValue(element, value) {
        element.focus();
        element.value = value;
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
        element.dispatchEvent(new Event('blur', { bubbles: true }));
      }
      
      async function selectDropdown(inputId, searchText) {
        const input = document.getElementById(inputId);
        if (!input) {
          console.log('[SheerID] 未找到输入框:', inputId);
          return false;
        }
        
        console.log('[SheerID] 选择下拉框:', inputId, '值:', searchText);
        
        const menuId = inputId + '-menu';
        
        // 找到下拉按钮
        const container = input.closest('.sid-input-select-list');
        const selectButton = container?.querySelector('.sid-input-select-button');
        
        // 1. 点击下拉按钮打开菜单
        if (selectButton) {
          selectButton.click();
          console.log('[SheerID] 点击下拉按钮');
        } else {
          // 没有按钮就点击输入框
          input.click();
        }
        
        // 2. 等待选项出现
        let options = null;
        for (let i = 0; i < 20; i++) {
          await new Promise(r => setTimeout(r, 100));
          const menu = document.getElementById(menuId);
          options = menu?.querySelectorAll('[role="option"]');
          if (options && options.length > 0) {
            console.log('[SheerID] 选项已加载:', options.length);
            break;
          }
        }
        
        if (!options || options.length === 0) {
          console.log('[SheerID] 未找到选项，尝试输入触发');
          // 尝试输入触发
          input.focus();
          input.value = searchText;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          
          for (let i = 0; i < 10; i++) {
            await new Promise(r => setTimeout(r, 100));
            const menu = document.getElementById(menuId);
            options = menu?.querySelectorAll('[role="option"]');
            if (options && options.length > 0) break;
          }
        }
        
        // 3. 点击匹配的选项
        if (options && options.length > 0) {
          const searchLower = searchText.toLowerCase();
          let targetOpt = null;
          
          for (const opt of options) {
            const optText = opt.textContent.trim().toLowerCase();
            if (optText === searchLower || optText.includes(searchLower) || searchLower.includes(optText)) {
              targetOpt = opt;
              break;
            }
          }
          
          if (!targetOpt) targetOpt = options[0];
          
          console.log('[SheerID] 选择:', targetOpt.textContent.trim());
          
          targetOpt.scrollIntoView({ block: 'nearest' });
          await new Promise(r => setTimeout(r, 50));
          
          targetOpt.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
          await new Promise(r => setTimeout(r, 30));
          targetOpt.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
          await new Promise(r => setTimeout(r, 30));
          targetOpt.click();
          
          await new Promise(r => setTimeout(r, 200));
          console.log('[SheerID] 选择后值:', input.value);
          return true;
        }
        
        // 4. 备用：键盘
        console.log('[SheerID] 使用键盘选择');
        input.focus();
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        await new Promise(r => setTimeout(r, 100));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await new Promise(r => setTimeout(r, 100));
        return false;
      }
      
      // 1. 选择 Status: Veteran
      const statusInput = document.getElementById('sid-military-status');
      if (statusInput) {
        console.log('[SheerID] 选择 Status: Veteran');
        await selectDropdown('sid-military-status', 'Veteran');
        await new Promise(r => setTimeout(r, 1500)); // 等待表单刷新
      }
      
      // 等待 Branch 字段出现
      let branchInput = null;
      for (let i = 0; i < 30; i++) {
        branchInput = document.getElementById('sid-branch-of-service');
        if (branchInput) break;
        await new Promise(r => setTimeout(r, 200));
      }
      
      if (!branchInput) {
        console.error('[SheerID] Branch 字段未出现');
        return;
      }
      
      // 2. 选择 Branch
      const branchValue = matchBranch(data.branch);
      console.log('[SheerID] 选择 Branch:', branchValue);
      await selectDropdown('sid-branch-of-service', branchValue);
      await new Promise(r => setTimeout(r, 500));
      
      // 3. First Name
      const firstNameInput = document.getElementById('sid-first-name');
      if (firstNameInput) setInputValue(firstNameInput, data.firstName);
      
      // 4. Last Name
      const lastNameInput = document.getElementById('sid-last-name');
      if (lastNameInput) setInputValue(lastNameInput, data.lastName);
      
      // 5. Date of Birth
      await selectDropdown('sid-birthdate__month', monthNames[data.dobMonth]);
      await new Promise(r => setTimeout(r, 300));
      
      const dobDay = document.getElementById('sid-birthdate-day');
      if (dobDay) setInputValue(dobDay, data.dobDay.toString());
      
      const dobYear = document.getElementById('sid-birthdate-year');
      if (dobYear) setInputValue(dobYear, data.dobYear);
      
      // 6. Discharge Date
      await selectDropdown('sid-discharge-date__month', monthNames[data.dodMonth]);
      await new Promise(r => setTimeout(r, 300));
      
      const dodDay = document.getElementById('sid-discharge-date-day');
      if (dodDay) setInputValue(dodDay, data.dodDay.toString());
      
      const dodYear = document.getElementById('sid-discharge-date-year');
      if (dodYear) setInputValue(dodYear, '2025');
      
      // 7. Email
      if (data.email) {
        const emailInput = document.getElementById('sid-email');
        if (emailInput) setInputValue(emailInput, data.email);
      }
      
      // 8. 点击提交
      await new Promise(r => setTimeout(r, 1000));
      const submitBtn = document.getElementById('sid-submit-btn-collect-info');
      if (submitBtn) {
        submitBtn.click();
      }
    }
    
    // 持续监听页面变化，检测错误和claim offer
    function startErrorMonitor() {
      let lastCheck = 0;
      
      const observer = new MutationObserver(async () => {
        const now = Date.now();
        // 防抖：500ms 内只检查一次
        if (now - lastCheck < 500) return;
        lastCheck = now;
        
        // 检查插件是否启用
        if (!await isPluginEnabled()) {
          observer.disconnect();
          return;
        }
        
        await checkForErrorAndRetry();
      });
      
      if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      }
      
      // 60秒后停止监听
      setTimeout(() => observer.disconnect(), 60000);
    }
    
    // 定时轮询检测（作为 MutationObserver 的备用方案，解决 Edge 兼容性问题）
    function startPollingCheck() {
      let checkCount = 0;
      const maxChecks = 60; // 最多检测60次（30秒）
      
      const intervalId = setInterval(async () => {
        checkCount++;
        
        // 检查插件是否启用
        if (!await isPluginEnabled()) {
          clearInterval(intervalId);
          return;
        }
        
        const result = await checkForErrorAndRetry();
        
        // 如果检测到错误或达到最大次数，停止轮询
        if (result || checkCount >= maxChecks) {
          clearInterval(intervalId);
        }
      }, 500); // 每500ms检测一次
    }
    
    // 等待页面加载后执行
    if (document.readyState === 'complete') {
      setTimeout(autoFillSheerIdForm, 500);
      setTimeout(startErrorMonitor, 1000);
      setTimeout(startPollingCheck, 1500); // 启动轮询作为备用
    } else {
      window.addEventListener('load', () => {
        setTimeout(autoFillSheerIdForm, 500);
        setTimeout(startErrorMonitor, 1000);
        setTimeout(startPollingCheck, 1500); // 启动轮询作为备用
      });
    }
  }
})();
