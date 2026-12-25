# 古诗词影像 · Three.js

把一首诗拆成一组有时长、动作和机位的镜头，先看关键帧，再用 Three.js 和 WebGPU 逐帧渲染。比如「移舟泊烟渚」让灯舟缓缓停住，「江清月近人」把镜头移到水中的月影。改动其中一句的机位，可以单独重拍该镜。

内附孟浩然《宿建德江》四镜和王维《山居秋暝》八镜。默认成片为 1920×1080、60 fps 横屏 MP4，另存 SRT 字幕、分镜表和检查结果。内置山水景片、三维松树和船模，换到雪原或人物近景时需另配场景。

## 先生成分镜

将整个目录放在 `~/.codex/skills/threejs-poetry-video` 并重开 Codex 会话，就可以说：

> 用 $threejs-poetry-video 做孟浩然《宿建德江》。按原句分四镜，先给我分镜表和关键帧，暂时不合成朗诵。

也可以单独运行脚本。在解压后的仓库根目录执行以下命令。第一步只需要 Python 3.9 或更新版本，使用尚不存在的工作目录。

```sh
SK="$PWD"
D="$HOME/jiande-01"
python3 "$SK/scripts/episode.py" new "$D" --from-poem jiande
python3 "$SK/scripts/episode.py" plan "$D"
```

打开 `$D/plan/storyboard.md` 和 `$D/plan/poem.srt`。修改 `$D/episode.json` 后重新运行 plan。换用八镜示例时，把 jiande 改成 autumn，同时换个新目录。

## 预览和出片

在同一终端继续。准备好 Node.js 22+、npm、FFmpeg 和 ffprobe。预览和渲染需要支持硬件 WebGPU 的 Chromium 浏览器。浏览器安装与依赖详情见[运行与镜头配置](references/production.md)。

```sh
python3 -m venv "$D/.venv"
. "$D/.venv/bin/activate"
python3 -m pip install -r "$SK/scripts/requirements.txt"
python3 -m playwright install chromium
(cd "$D" && npm install --ignore-scripts)
node "$SK/scripts/check_webgpu.mjs" "$D/stage" --strict
python3 "$SK/scripts/episode.py" preview "$D" --version look1
```

在 `$D/preview/look1` 检查题名和逐句画面。下面的试片只有配乐，无须上传诗文或录音。

```sh
python3 "$SK/scripts/episode.py" render "$D" --version draft1 --draft --audio music
```

正式版去掉 `--draft` 并使用新版本号。自录朗诵按片头、第一句、第二句依次保存为 `$D/recordings/00.wav`、`01.wav`、`02.wav` 等，使用 `--audio local`。如选择在线语音，需另装 edge-tts，先核准文本和声音的使用权限。仓库没有附带个人录音或语音凭证。

成片在 `$D/renders/版本号/film.mp4`。已有版本不会被覆盖。按[验片指南](references/review.md)检查运动、字幕和声音。更多用法见 [SKILL.md](SKILL.md)。

## 许可和来源

- 自有脚本及文档采用 [MIT](LICENSE)。再分发请保留版权与许可声明。
- [Three.js r187](https://github.com/mrdoob/three.js/tree/r187) 采用 [MIT](assets/Three-LICENSE)。[Vitrine](https://github.com/felixpy/vitrine/tree/049dbba75ded3fb8f28403529e5237b0f683a340) 的松树模型和检查工具保留[原 MIT 声明](assets/Vitrine-LICENSE)。
- 字体 [Ma Shan Zheng](assets/stage/assets/mashanzheng-OFL.txt) 和 [Zhi Mang Xing](assets/stage/assets/zhimangxing-OFL.txt) 分别遵循 SIL Open Font License 1.1。随包分发字体时请保留相应的版权和许可文件。
- 示例包含生成的山水景片、叶片纹理及项目制作的船模。代码许可不替代其他素材、第三方服务和新增配音的授权。发布作品前请核对所用素材和声音的使用范围。
