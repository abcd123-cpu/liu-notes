# 圣诞奇遇

[打开圣诞夜](https://abcd123-cpu.github.io/liu-notes/)

比个耶，拆开七张圣诞故事卡。也可以点树下的礼物，或用下方四个按钮直接玩。右上角可以开启音乐、切换全屏和查看玩法。

| 对着镜头 | 页面上的变化 | 鼠标或触屏 |
| --- | --- | --- |
| 张开手掌并左右移动 | 飘起大雪，风向跟着手掌改变 | 点雪人或「张开手掌」 |
| 伸出食指，收起其他手指 | 用指尖画出星光 | 在页面空白处拖动，或点「伸出食指」看星光画心 |
| 微笑 | 夜空绽放烟花 | 点树顶星星或「露出微笑」 |
| 伸出食指和中指比耶 | 拆礼物，看故事卡 | 点树下礼盒或「比个耶」 |
| 在卡片前张开手掌，向左或向右挥 | 下一张或上一张 | 滑动卡片、点箭头或按方向键 |
| 在卡片前握拳 | 收起礼物 | 点右上角的关闭按钮或按 Esc |

让整只手入镜，动作保持约半秒。想再次触发时，先放下手或放松表情。尽量正对光源。摄像头打不开时，可以从应用内浏览器切换到系统浏览器，并检查站点相机权限。

## 隐私和加载

- 页面打开时不请求摄像头。点击开启并同意后，浏览器在本机处理视频。页面不请求麦克风，不上传或保存访客的画面、手部坐标和表情分数。
- 首次开启识别会从本站下载约 12 MB 压缩模型及运行文件。识别优先在 Web Worker 中执行，不支持时会尝试在主线程运行。关闭摄像头或切换到后台会停止视频轨道。
- 故事卡是预先制作的插画。网站是公开的，任何知道静态文件地址的人都能访问插画。手势只用于互动。原始照片目录 `img/` 未纳入发布。

## 本地运行和部署

静态入口是仓库根目录的 `index.html`。无需构建或安装运行依赖。GitHub Pages 使用 `main` 分支的 `/ (root)`。如果迁移网站，记得同步修改 `index.html` 的分享预览地址。

从项目根目录启动本地预览，访问 [localhost](http://localhost:8000/)。

```sh
python -m http.server 8000 --bind 127.0.0.1
```

请使用 HTTPS 或 localhost。直接双击 HTML 文件可能无法加载模块和识别资源。相册插画位于 `assets/photos/`，每张的文案和图片说明在 `js/album.js`。手势判断和防误触时间在 `js/gestures.js`。

使用 Node.js 22.7 或更新版本运行测试。

```sh
node --test tests/*.test.mjs
```

## 资源与许可

- 浏览器识别使用 [MediaPipe Tasks Vision 0.10.21](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/0.10.21)。运行文件由 npm 包提供，ES 模块扩展名改为 `.js`。参见 [Apache 2.0 许可](assets/vision/LICENSE.txt)。
- [手部关键点](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web)和[面部表情](https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker?tab=Web)模型来自 Google 的 [Hand Landmarker](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) 和 [Face Landmarker](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)。模型和 WASM 以 gzip 无损压缩，加载器会按浏览器能力选择一份 WASM。
- 仅在浏览器缺少原生解压时使用 [pako 1.0.11](https://github.com/nodeca/pako/tree/1.0.11) 的 inflate 组件，见 [MIT 许可](assets/vision/pako-LICENSE.txt)。
- 英文标题使用 [Great Vibes](https://fonts.google.com/specimen/Great+Vibes)，见 [SIL Open Font License](assets/type/great-vibes-OFL.txt)。传统圣诞曲《We Wish You a Merry Christmas》用 Web Audio 在浏览器中合成。
- 雪景与七张故事卡由内置图像生成工具制作，故事卡参考了项目所有者提供的照片。
