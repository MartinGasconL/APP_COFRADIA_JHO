import { Component } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';

@Component({
  imports: [RouterLink, NgTemplateOutlet],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
})
export class Landing {
  readonly mostrarHistoria = false;

  closeAfterNavigation(menu: HTMLDetailsElement) {
    // Let the browser follow the anchor before hiding its link.
    setTimeout(() => { menu.open = false; });
  }
}

