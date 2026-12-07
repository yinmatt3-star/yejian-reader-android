# 叶间阅读器 · Android 1.0.0

一款安静的**本地电子书阅读器**。书、进度、笔记和阅读统计都留在这台手机上：不用注册，没有广告，也不会把你的书上传到任何地方。

> 功能介绍页（可直接在浏览器打开）：[docs/index.html](docs/index.html)
> 发布安装包：[releases/yejian-reader-1.0.0-android.apk](releases/yejian-reader-1.0.0-android.apk)

---

## 重要声明

- **本项目只是本地阅读工具。** 项目本身不内置、不提供、不托管、不分发任何图书或出版物，也不提供书源。
- 请**仅导入你依法有权阅读的文件**（自己购买的电子书、自有文档、公版作品等）。不要用它传播盗版内容。
- 应用**不破解 DRM**，受版权保护措施保护的 Kindle / EPUB 文件无法导入。
- 网盘导入只是把**你自己账号里**的文件下载到本机阅读，与夸克、百度、坚果云等服务商没有任何官方关联。
- EPUB、PDF、Kindle、AZW 等名称及其商标归各自权利人所有；本项目与相关权利人无隶属或授权关系。
- 本项目按 [Apache License 2.0](LICENSE) 开源，附带第三方组件说明见 [NOTICE](NOTICE)。软件按「现状」提供，作者不对使用后果承担责任。

---

## 功能

- **书库**：网格 / 列表、搜索、筛选、排序、最近阅读、标记读完
- **导入**：本地文件、夸克、百度、坚果云、直链，共 5 种方式
- **阅读**：单栏排版，翻页 / 滚动两种模式，目录跳转与全文搜索
- **排版**：字号、行距、段距、页边距、对齐、字体、纸张主题自由调整
- **标注**：划线、笔记、书签分类归档，可跳回原文
- **统计**：周 / 月 / 年视图，自动记录阅读时长，数据仅存本机

支持格式：EPUB、PDF、TXT、Markdown、HTML、DOCX、FB2、CBZ、MOBI、AZW、AZW3。

## 隐私

- 书籍、阅读进度、书签、笔记与统计全部保存在设备本地的 IndexedDB / localStorage。
- 没有账号体系，不采集用户数据，不接入任何统计或广告 SDK。
- 使用坚果云导入时，你填写的账号与应用密码仅保存在本机，可在导入面板点「退出」清除；这些信息不经过本项目服务器。
- 应用保留 `INTERNET` 权限，仅用于你主动发起的网盘文件导入和直链下载。

---

## 从源码构建

环境：Node.js 20+、Android Studio、Android SDK 34（含 Build Tools 34.0.0）、JDK 17。

```bash
cd app
npm install
npm run build:android     # 生成 dist-mobile
npx cap sync android      # 同步 Web 资源到 android/app/src/main/assets/public

cd android
./gradlew assembleDebug   # Windows 下用 gradlew.bat
```

产物：`app/android/app/build/outputs/apk/debug/app-debug.apk`。

> `cap sync` 会重新生成 `capacitor-cordova-android-plugins/` 和 `app/src/main/assets/`，这些目录按设计不入库。
> 若构建环境无法直连 `dl.google.com`，`app/android/build.gradle` 已配置阿里云镜像。
> 若项目路径包含中文目录，可在 `app/android/gradle.properties` 打开 `android.overridePathCheck=true`。

### 关于 release 签名

**签名密钥不随源码公开**，因此从源码构建的 Release 包与仓库里提供的 APK 签名不同，不能互相覆盖安装。

要用自己的密钥签名，有两种方式：

1. Android Studio 菜单 `Build → Generate Signed Bundle / APK`，按向导选择自己的 keystore；
2. 命令行：先在本地新建 `app/android/keystore.properties`（已被 `.gitignore` 忽略，绝不提交）：

   ```properties
   storeFile=/绝对路径/你的密钥.jks
   storePassword=你的仓库密码
   keyAlias=你的别名
   keyPassword=你的密钥密码
   ```

   然后在 `app/android/app/build.gradle` 的 `android { }` 内加入：

   ```groovy
   def ksFile = rootProject.file('keystore.properties')
   if (ksFile.exists()) {
       def props = new Properties()
       props.load(new FileInputStream(ksFile))
       signingConfigs {
           release {
               storeFile file(props['storeFile'])
               storePassword props['storePassword']
               keyAlias props['keyAlias']
               keyPassword props['keyPassword']
           }
       }
   }
   ```

   并在 `buildTypes.release` 中加入 `signingConfig signingConfigs.release`。

---

## 目录结构

```
├── LICENSE                   Apache License 2.0 全文
├── NOTICE                    版权与第三方组件声明
├── README.md                 本文件
├── 上传说明.md                GitHub 上传 / Pages / Release 操作说明
├── app/
│   ├── src/                   React 前端源码
│   ├── public/                pdf.js 资源与图标
│   └── android/               Capacitor Android 工程（不含密钥与生成文件）
├── docs/index.html            功能介绍页（单文件，图片已内嵌，可直接用 GitHub Pages 托管）
└── releases/                  已签名的 1.0.0 APK
```

## 许可证

[Apache License 2.0](LICENSE) · Copyright © 2026 Ye Jian Studio
