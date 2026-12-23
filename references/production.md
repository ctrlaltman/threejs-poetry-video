# 运行与镜头配置

## 环境

- Python 3.9+、FFmpeg 和 ffprobe，FFmpeg 需有 libx264、AAC、drawtext、loudnorm。Python 核心依赖为 numpy、scipy、playwright。步态检查另需 opencv-python。Node 22+ 用于静态检查。预览与渲染需要可用的 WebGPU 硬件浏览器。脚本只在本机随机端口临时提供集内场景，退出即关闭。不要从不可信项目直接执行 JavaScript。
- 解压版可将整个 threejs-poetry-video 目录放在 ~/.codex/skills/ 下，保留本地已有版本，重开会话。使用已有环境或在独立虚拟环境执行 `python3 -m pip install -r "$SK/scripts/requirements.txt"`。若缺浏览器，按本地平台安装 Playwright Chromium，或把 POETRY_BROWSER 设为可执行文件路径。若浏览器仅支持软件回退，输出分镜和具体阻塞，勿冒充硬件渲染。
- 每集 new 生成 package.json，固定 three 0.187.0。优先使用 POETRY_THREE 指向的 three 包目录，或集内 node_modules/three，或本工程原有依赖。缺少时在集目录执行 `npm install --ignore-scripts`。新建命令只复制模板，无自动下载或联网生成。Skill 整体复制到新环境也可按此安装。
- 格式示例见 [四句样例](../assets/poems/jiande.json) 与 [八句样例](../assets/poems/autumn.json)。每集直接改 episode.json，stage/ 为该集可编辑副本。plan 重做时间表。preview 和 render 分别保留独立版本。配置或脚本失败的试次可换版本重跑。

## 配置

- title、author 为画面题名和印章文字。era 用于记录朝代。长题用 10 字以内短题，完整题名写入简介。intro 为第一镜开头的读题秒数。voice 和 rate 指定在线声线与语速。music 为伴奏移调半音数，通常 −3 至 3。
- shots 逐项给 line 原句、beat 可见变化、scene 场景名、seconds 正文时长。首镜总长另加 intro。末句留淡出。单镜以 60 帧为时间基取整。五言默认在第二字后停顿。需要校音时才设 read、title_read，它们只影响合成读音。换诗须清除旧的读音覆盖，重新对照读稿与画面。七言、词牌和长句优先手工标停连，逐字检查字体覆盖与露字时长。
- 需要自定 camera 时用两个长度为 7 的数组，依次为机位 xyz、目标 xyz、垂直视角角度。例 `[[0,1,7,0,3,-48,35],[0,1,7,1,4,-52,31]]`。中间使用缓入缓出。walk 固定机位，只可改变目标与视角。
- 不支持的画幅要改相机比例、渲染分辨率、字幕安全区和检查规格后重测。不要拉伸横版。

| 场景 | 画面与动作 |
|---|---|
| lake / dusk | 月山、远屋、红枫，后者有渐退的暖色 |
| mooring / home | 灯舟由动而停，或在远山前驶离 |
| boat | 乌篷船穿过莲叶 |
| reflection / leaf | 纯月影，或枫叶落水形成涟漪 |
| pines / stream | 松枝框月，或石上泉水与飞沫 |
| petal | 花瓣落在荷塘 |
| walk | 两位浣女提篮沿石径走向亮窗，含片头时总长也须为 4.6 秒 |

修改场景后执行 `node "$SK/scripts/check_webgpu.mjs" "$D/stage" --strict`，再通过 preview 检验真实浏览器。

新场景在集内 stage/stage.js 的 maps 和 frame 中注册，给 scripts/episode.py 的 SCENES 做项目局部副本或扩展。保留原模板。用镜头局部时间驱动物件，避免前镜时长改变而污染下一镜缓存。stage/assets 存放景片、透明叶片纹理、字体和船松模型。更换景片须重新校准水线与透视。背景有静止人物时，先用获准的空景或去人景片，再加真正的三维人物。

## 声音

1. 本地录音使用 `--audio local`。按片头、第一句、第二句顺序放入 recordings/00.wav、01.wav、02.wav 等。检查每句录音和诗句一致。片头也要有录音。
2. 使用已授权在线声源时，在安装 edge-tts 的环境执行 `python3 "$SK/scripts/voice.py" "$D" --online`。检查 voice/ 内的结果。以文字、音色及语速区分缓存。生成失败留下 .part，先确认是否已有可用音频及服务请求状态。成功后用 `--audio cached`。测试使用 edge-tts 7.4.2。工具不保管任何密钥。
3. `--audio music` 仅配乐。人声校正、去齿音、伴奏避让、弦箫合成在 score.py。过长人声会阻止出片，优先延长对应镜头或重录。伴奏只用有音高的音符，不引入持续白噪声。可先用 `--draft` 检查 960×540 的整片节奏。

## 复用来源

从项目《山居秋暝》V5 提取。复用 [Vitrine](https://github.com/felixpy/vitrine) 的松树与验片脚本、[Three.js r187](https://github.com/mrdoob/three.js/tree/r187) 的 WebGPU 和 BufferGeometryUtils。沿用 MIT 许可，见 assets/ 下两份 LICENSE。字体为 Zhi Mang Xing 与 Ma Shan Zheng，OFL 随字体保留。已核查上游示例与本地依赖版本。考虑过 [CCapture](https://github.com/spite/ccapture.js) 的时钟接管方式，现有工程采用显式分帧时间，更方便跳到指定帧和镜头重拍。自带背景适合本系列，使用其他来源或准备公开发行时另核许可。
