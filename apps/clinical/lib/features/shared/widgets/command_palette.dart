import 'package:cc_core/theme/motion.dart';
import 'package:flutter/services.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

class PaletteAction {
  const PaletteAction({required this.icon, required this.label, required this.run, this.group = 'Go to'});
  final IconData icon;
  final String label;
  final String group;
  final VoidCallback run;
}

Future<void> showCommandPalette(BuildContext context, List<PaletteAction> actions) {
  return showDialog<void>(
    context: context,
    builder: (ctx) => _CommandPalette(actions: actions),
  );
}

/// Wrap the desktop shell with this to open the palette on Ctrl+K / Cmd+K.
class CommandPaletteShortcut extends StatelessWidget {
  const CommandPaletteShortcut({super.key, required this.onOpen, required this.child});
  final VoidCallback onOpen;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return CallbackShortcuts(
      bindings: {
        const SingleActivator(LogicalKeyboardKey.keyK, control: true): onOpen,
        const SingleActivator(LogicalKeyboardKey.keyK, meta: true): onOpen,
      },
      child: Focus(autofocus: true, child: child),
    );
  }
}

class _CommandPalette extends StatefulWidget {
  const _CommandPalette({required this.actions});
  final List<PaletteAction> actions;

  @override
  State<_CommandPalette> createState() => _CommandPaletteState();
}

class _CommandPaletteState extends State<_CommandPalette> {
  final _query = TextEditingController();
  int _highlight = 0;

  @override
  void initState() {
    super.initState();
    _query.addListener(() => setState(() => _highlight = 0));
  }

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  List<PaletteAction> get _filtered {
    final q = _query.text.trim().toLowerCase();
    if (q.isEmpty) return widget.actions;
    return widget.actions.where((a) => a.label.toLowerCase().contains(q)).toList();
  }

  void _run(PaletteAction a) {
    Navigator.of(context).pop();
    a.run();
  }

  KeyEventResult _onKey(FocusNode node, KeyEvent e) {
    if (e is! KeyDownEvent && e is! KeyRepeatEvent) return KeyEventResult.ignored;
    final items = _filtered;
    if (e.logicalKey == LogicalKeyboardKey.arrowDown) {
      setState(() => _highlight = items.isEmpty ? 0 : (_highlight + 1) % items.length);
      return KeyEventResult.handled;
    }
    if (e.logicalKey == LogicalKeyboardKey.arrowUp) {
      setState(() => _highlight =
          items.isEmpty ? 0 : (_highlight - 1 + items.length) % items.length);
      return KeyEventResult.handled;
    }
    if (e.logicalKey == LogicalKeyboardKey.enter && items.isNotEmpty) {
      _run(items[_highlight.clamp(0, items.length - 1)]);
      return KeyEventResult.handled;
    }
    return KeyEventResult.ignored;
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final items = _filtered;
    return Align(
      alignment: const Alignment(0, -0.5),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 560, maxHeight: 440),
        child: Focus(
          onKeyEvent: _onKey,
          child: Card(
            padding: const EdgeInsets.all(8),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _query,
                  autofocus: true,
                  placeholder: const Text('Type a page or action…'),
                ),
                const SizedBox(height: 8),
                Flexible(
                  child: items.isEmpty
                      ? Padding(
                          padding: const EdgeInsets.all(24),
                          child: Text('No matches',
                              textAlign: TextAlign.center,
                              style: TextStyle(color: colors.mutedForeground)),
                        )
                      : ListView.builder(
                          shrinkWrap: true,
                          itemCount: items.length,
                          itemBuilder: (context, i) {
                            final a = items[i];
                            final active = i == _highlight;
                            return MouseRegion(
                              cursor: SystemMouseCursors.click,
                              onEnter: (_) => setState(() => _highlight = i),
                              child: GestureDetector(
                                onTap: () => _run(a),
                                child: AnimatedContainer(
                                  duration: AppMotion.fast,
                                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                                  decoration: BoxDecoration(
                                    color: active ? colors.muted : const Color(0x00000000),
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Row(
                                    children: [
                                      Icon(a.icon, size: 16, color: colors.mutedForeground),
                                      const SizedBox(width: 12),
                                      Expanded(child: Text(a.label, style: const TextStyle(fontSize: 14))),
                                      Text(a.group,
                                          style: TextStyle(fontSize: 11, color: colors.mutedForeground)),
                                    ],
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
