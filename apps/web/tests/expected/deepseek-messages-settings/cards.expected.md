- dialog "设置":
  - text: 设置
  - navigation:
<<<<<<< HEAD
    - text: 设置
    - button "通用设置":
      - img
      - text: 通用设置
    - button "模型":
      - img
      - text: 模型
    - button "插件":
      - img
      - text: 插件
    - button "Agent 预设":
      - img
      - text: Agent 预设
    - button "语言":
      - img
      - text: 语言
    - button "已归档会话":
      - img
      - text: 已归档会话
=======
    - button "通用设置"
    - button "模型"
    - button "内置插件"
    - button "Agent 预设"
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
  - button "打开配置文件"
  - button "关闭"
  - heading "模型" [level=2]
  - paragraph: 填入各提供商的 API 密钥即可使用其模型。
  - list:
    - listitem:
      - text: DeepSeek
      - img "API 密钥已配置"
      - button "编辑 DeepSeek (deepseek-official)": 编辑
      - text: DeepSeek deepseek-official API 密钥
      - button "认证说明": "?"
      - textbox "API 密钥":
<<<<<<< HEAD
        - /placeholder: 已配置：输入新值可替换
      - button "显示密钥"
=======
        - /placeholder: sk-messa••••••••••ding
      - paragraph: 使用已保存的 API key。
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
      - group:
        - text: 自定义设置 API 地址
        - textbox "API 地址":
          - /placeholder: https://api.deepseek.com/anthropic（默认使用环境 DEEPSEEK_BASE_URL）
        - text: 请填写兼容 Anthropic Messages 协议的 API 地址。
        - group "重试策略":
          - text: 重试策略
          - combobox "重试策略":
            - option "默认（仅临时错误）" [selected]
            - option "仅临时错误"
            - option "所有错误"
        - region "模型目录":
          - text: 模型目录 正在使用适配器默认模型
<<<<<<< HEAD
          - paragraph: 模型选择器中将不显示任何模型；目录外 ID 仍可直接发送。
          - button "添加模型":
            - img
            - text: 添加模型
=======
          - button "调整模型顺序 1"
          - textbox "模型 ID 1":
            - /placeholder: 模型 ID
            - text: deepseek-flash
          - button "模型选项 1"
          - button "删除模型 1"
          - textbox "显示名称 1":
            - /placeholder: 显示名称
            - text: DeepSeek-V4.1-Flash
          - button "调整模型顺序 2"
          - textbox "模型 ID 2":
            - /placeholder: 模型 ID
            - text: deepseek-v4-pro
          - button "模型选项 2"
          - button "删除模型 2"
          - textbox "显示名称 2":
            - /placeholder: 显示名称
            - text: DeepSeek-V4-Pro
          - button "添加模型"
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
      - button "取消"
      - button "保存"
  - button "添加模型提供商"
