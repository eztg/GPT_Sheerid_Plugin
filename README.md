# SheerID Auto Fill 自动填充插件

一个用于自动填充 SheerID 军人验证表单的 Chrome/Edge 浏览器扩展。

## 功能特性

- 🔄 自动跳转：从 ChatGPT veterans-claim 页面自动跳转到 SheerID 验证页面
- 📝 批量填充：支持批量导入数据，自动填充表单
- 🔁 错误重试：检测到验证错误时自动重新获取验证链接
- ✅ 成功检测：检测到 "Claim Offer" 时自动关闭插件
- 💾 数据持久化：保存填充数据和使用记录

## 安装方法

1. 下载插件文件夹
2. 打开 Chrome/Edge 浏览器，进入扩展管理页面
   - Chrome: `chrome://extensions/`
   - Edge: `edge://extensions/`
3. 开启「开发者模式」
4. 点击「加载已解压的扩展程序」
5. 选择插件文件夹

## 使用说明

### 数据格式

在批量数据框中输入数据，每行一条，格式为：

```
名|姓|军种|出生日期|退役日期
```

示例：
```
JOHN|DOE|US ARMY|1985-01-15|2024-06-01
JANE|SMITH|US NAVY|1990-03-20|2024-08-15
```

### 支持的军种

- Army
- Air Force
- Navy
- Marine Corps
- Coast Guard
- Space Force

### 操作步骤

1. 点击插件图标打开弹窗
2. 确保插件开关已开启
3. 输入或自动获取 Program ID
4. 粘贴批量数据
5. 设置当前序号和邮箱
6. 点击「保存」
7. 访问 `https://chatgpt.com/veterans-claim` 开始自动验证

### 功能按钮

- **保存**：保存当前配置到本地存储
- **填入表单**：手动触发填充当前页面表单
- **刷新 ID**：从当前页面重新获取 Program ID
- **清除**：清空已使用记录

## 工作流程

```
ChatGPT veterans-claim 页面
        ↓
   获取 accessToken
        ↓
   调用 create_verification API
        ↓
   获取 verification_id
        ↓
   跳转到 SheerID 验证页面
        ↓
   自动填充表单并提交
        ↓
   检测结果（成功/失败）
        ↓
   成功：关闭插件 / 失败：重新验证
```

## 注意事项

- 使用前请确保已登录 ChatGPT
- 数据格式必须正确，日期格式为 `YYYY-MM-DD`
- 验证成功后插件会自动关闭，需手动重新开启
- 建议在使用前备份数据

## 文件结构

```
sheerid_input/
├── manifest.json    # 扩展配置文件
├── popup.html       # 弹窗界面
├── popup.js         # 弹窗逻辑（已混淆）
├── content.js       # 内容脚本
└── README.md        # 说明文档
```

## 权限说明

- `storage`：保存配置和数据
- `activeTab`：访问当前标签页
- `scripting`：注入脚本
- `host_permissions`：访问 SheerID 和 ChatGPT 相关域名

## 作者

dy安心大油条
