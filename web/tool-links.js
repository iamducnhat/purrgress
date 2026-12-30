// The directory and plain text version work even without clipboard access.
if (navigator.clipboard?.writeText) {
  const vi = document.documentElement.lang === 'vi'
  for (const group of document.querySelectorAll('.tool-directory section')) {
    const button = group.querySelector('button')
    const label = button.textContent
    const status = group.querySelector('[role="status"]')
    const rows = [...group.querySelectorAll('li')]
    const text = [
      group.querySelector('h2').textContent,
      ...rows.map((row) => row.querySelector('span').textContent + '\n' + row.querySelector('a').href),
    ].join('\n')
    let timer
    let pending = false
    button.hidden = false
    button.addEventListener('click', async () => {
      if (pending) return
      pending = true
      clearTimeout(timer)
      try {
        await navigator.clipboard.writeText(text)
        button.textContent = vi ? 'Đã sao chép' : 'Copied'
        status.className = 'copy-success'
        status.textContent = vi
          ? 'Đã sao chép ' + rows.length + ' liên kết.'
          : 'Copied ' + rows.length + ' links.'
      } catch {
        status.className = ''
        button.textContent = label
        status.textContent = vi
          ? 'Mở tệp .txt để sao chép thủ công.'
          : 'Open the .txt file to copy the links manually.'
      }
      pending = false
      timer = setTimeout(() => {
        button.textContent = label
        status.textContent = ''
      }, 4500)
    })
  }
}
