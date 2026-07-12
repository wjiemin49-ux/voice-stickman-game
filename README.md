# 声控火柴人

一个单文件、Canvas 绘制的网页声控火柴人闯关小游戏。声音只在浏览器本地实时分析，不会上传或保存。

在线试玩：[wangjiemin.com/huochairen](https://wangjiemin.com/huochairen)

## 运行

推荐通过本地静态服务器打开，以便浏览器允许麦克风：

```powershell
python -m http.server 8000
```

访问 `http://127.0.0.1:8000`，允许麦克风权限后先使用“麦克风测试”调节灵敏度。

## 控制

- 轻声持续：向右走。
- 短促大声，随后收声：跳跃。
- 持续较大声音：驱动特定机关。
- 键盘调试：右方向键走、空格跳、`R` 重开、`M` 切换麦克风/键盘模式。

## 测试

```powershell
node --test ux-regression.test.js
```

## License

[MIT](LICENSE)
