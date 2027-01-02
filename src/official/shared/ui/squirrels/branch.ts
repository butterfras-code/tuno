// A piece of the booth oak. Keep the sunlit top under both sets of feet at y = 735.
export function branch(family: 'storybook' | 'classic', opacity: number | string = 1) {
  const classic = family === 'classic';
  return `<g data-part="branch" opacity="${opacity}" stroke="#4b3026" stroke-width="${classic ? 6 : 4}" stroke-linejoin="round" stroke-linecap="round">
    <path fill="#a85e36" d="M106 703Q150 723 208 719C379 713 557 735 744 718Q821 712 874 683L888 727Q819 760 734 767Q664 770 603 783Q547 793 499 785C369 767 246 785 123 768Z"/>
    <path fill="#efb868" stroke="none" d="M111 710Q162 726 211 722C402 717 536 738 744 721Q821 716 873 688L877 703C748 762 533 743 389 743Q206 736 117 747Z"/>
    ${classic ? '' : `<path fill="#78422f" stroke="none" d="M126 755Q283 761 391 754L333 763Q444 765 507 775Q559 784 651 761L626 772Q564 792 502 783C360 763 242 784 126 766Z"/>
    <path fill="none" stroke="#6f3929" stroke-width="4" d="M174 754Q256 760 310 750M436 759Q470 759 495 765T558 768M654 756Q745 761 824 735"/>
    <path fill="none" stroke="#f2ae5e" d="M215 765L271 766M589 763L632 756M776 740L802 734"/>`}
    <ellipse fill="#edb470" cx="115" cy="736" rx="18" ry="34" transform="rotate(-15 115 736)"/>
    <path fill="none" stroke="#965330" d="M119 754Q106 745 110 722Q116 715 121 735L120 742"/>
    <path fill="#75973b" d="M168 738Q133 710 145 667Q187 683 168 738Q201 697 229 715Q206 748 168 738ZM831 727Q826 681 859 655Q880 694 831 727Q876 702 913 732Q877 764 831 727Z"/>
    <path fill="#a5bf46" d="M148 730Q95 727 85 684Q129 686 148 730ZM844 739Q880 745 879 786Q841 779 844 739Z"/>
    <path fill="none" stroke="#40582b" stroke-width="3" d="M100 696L141 725M155 687L168 738L205 722M851 677L831 727L889 732M845 742L867 771"/>
  </g>`;
}
