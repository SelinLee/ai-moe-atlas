# 福宝 · Fubao

福宝是一只傲娇但靠谱的橘白猫代码搭档，也是一个兼容 Codex v2 动画规范的自定义宠物。

![福宝动画状态预览](preview.png)

## 特性

- Codex v2 宠物图集：`8 × 11` 网格
- 单帧尺寸：`192 × 208`
- 完整图集：`1536 × 2288`
- 包含待机、移动、挥手、跳跃、失败、等待、工作、检查和 16 个环视方向
- 透明 RGBA WebP，已通过结构、透明度和视觉 QA

## 安装

先克隆仓库：

```powershell
git clone https://github.com/RayshineRen/fubao-codex-pet.git
cd fubao-codex-pet
```

将宠物文件复制到 Codex 的自定义宠物目录：

```powershell
$petDir = Join-Path $env:USERPROFILE ".codex\pets\fubao"
New-Item -ItemType Directory -Force -Path $petDir | Out-Null
Copy-Item .\pet.json, .\spritesheet.webp -Destination $petDir -Force
```

如果 Codex 正在运行，请重新启动应用，然后在宠物选择中找到“福宝”。

## 文件

- `pet.json`：宠物清单及 v2 版本声明
- `spritesheet.webp`：最终透明动画图集
- `preview.png`：所有动画状态的静态预览

仓库只包含最终发布素材。生成时使用的原始猫咪照片、提示词、本机路径、缓存和未通过 QA 的版本均未公开。

## 授权与署名

本仓库中的福宝美术资源与宠物配置采用
[Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)
许可证。

使用或修改时请保留以下署名：

> 福宝（Fubao）by RayshineRen — CC BY 4.0

AI-assisted artwork based on private reference photos supplied by the pet owner. The reference photos are not included in this repository.

## Disclaimer

This is a community-created custom pet asset and is not an official OpenAI project.
